/**
 * FreedomOS - Plan rules: which tasks a person gets.
 *
 * Plain if/then logic, ported from the land planner prototype with the task
 * wording unchanged. No AI, no randomness: the same answers always give the
 * same tasks. Scheduling into months happens in schedule.js.
 *
 * NOTE: task wording here (including safety steps) came from the prototype
 * and has not been source-checked yet. Lessons carry the checked guidance.
 *
 * Task fields:
 *   id, title, why    what to do and why
 *   kind              'plan' | 'learn' | 'observe' | 'ground' | 'build' | 'plant' | 'safety' | 'care'
 *   lesson            key of LESSONS, or null
 *   load              effort units (1 small, 2 medium, 3 big)
 *   phase             1 = placed first, 2 = placed after weekly care is added
 *   after             ids that must be placed in an earlier or same month
 *   window            [fromMonth, toMonth] calendar months it may go in, or null
 *   needsThawedGround true if it cannot happen while the ground is frozen
 *   digs              true if it involves digging (triggers the utility-call step)
 *   fixedMonthIndex   if set, always placed in this plan month (0 = first)
 *   notes             extra tips from the person's answers
 */

import { FROST, wrapMonth } from './calendar.js';

/**
 * @param {object} a answers from normalizeAnswers()
 * @returns {{tasks: object[], later: object[], banners: object[], food: boolean, shopping: boolean}}
 */
export function buildTasks(a) {
  const [last, first] = FROST[a.zone];
  const goal = (g) => a.goals.includes(g);
  const flag = (f) => a.flags.includes(f);
  const have = (h) => a.have.includes(h);

  const shopping = a.tenure === 'shopping';
  const rent = a.tenure === 'rent';
  const food = goal('veg') || goal('grocery') || goal('income');
  const contam = shopping || flag('industrial') || flag('oldpaint') || flag('unknown');
  const rainOnly = a.water.includes('rain') && a.water.length === 1;
  const beginner = a.experience === 'none';

  const tasks = [];
  const later = [];
  const banners = [];
  const add = (t) =>
    tasks.push({
      load: 1, phase: 1, kind: 'plan', after: [], notes: [], lesson: null,
      window: null, needsThawedGround: false, digs: false, fixedMonthIndex: null,
      ...t,
      order: tasks.length,
    });

  // Still shopping: help them choose land well.
  if (shopping) {
    banners.push({ heading: 'You are still shopping.', text: 'This plan helps you choose well and practice now. Building tasks wait until you have land.' });
    add({ id: 'buying', title: 'Before you buy: check water, zoning, flood zone and past land use', why: "These four decide what the land can do for you. Ask for the land's history in writing.", lesson: 'land', kind: 'safety' });
  }
  // Renting: ask before building.
  if (rent) add({ id: 'landlord', title: 'Get written permission from your landlord or community', why: 'Beds, trees and coops can break a lease or park rules. Ask before you build.', kind: 'safety' });

  // Everyone: learn first, observe first.
  add({ id: 'permaculture', title: 'Read the permaculture basics', why: 'The big idea for year one: watch the land for a full season before you change much.', lesson: 'permaculture', kind: 'learn' });
  if (goal('grocery')) add({ id: 'baseline', title: 'Track your grocery spending for one month', why: 'A baseline shows what your garden saves you later.' });

  const sunNotes = flag('shade') ? ['You said it is mostly shady. Hunt for the sunniest corner, or plan shade-tolerant crops.'] : [];
  add({
    id: 'observe-sun',
    title: shopping ? 'Visit at morning, noon and evening and note where the sun falls' : 'Map the sun: note sunny and shady spots morning, noon and evening',
    why: 'Most vegetables want about 6 or more hours of direct sun, so this decides where beds go.',
    lesson: 'reading', kind: 'observe', notes: sunNotes,
  });

  const waterNotes = [];
  if (flag('wet')) waterNotes.push('Mark your wet spots now. Keep beds, coops and trees out of them.');
  if (a.terrain !== 'flat') waterNotes.push('On a slope, run beds across the hill, not up and down, to slow runoff.');
  add({
    id: 'observe-water',
    title: shopping ? 'Visit after a heavy rain and see where water runs' : 'Watch where water runs after a heavy rain',
    why: 'Water shows you the slopes, wet spots and low spots that a map will not.',
    lesson: 'reading', kind: 'observe', notes: waterNotes,
  });

  const mapNotes = [];
  if (a.acres === 'lt1') mapNotes.push('On a small lot every square foot counts. Beds, containers and one tree go a long way.');
  if (a.acres === '10+') mapNotes.push('Keep year one to one small area near the house. Ten acres is too much to care for at once.');
  if (!shopping) add({ id: 'base-map', title: 'Sketch a base map: house, trees, slope, water and sun', why: 'One page you can add to all year. Every later choice starts here.', lesson: 'reading', kind: 'observe', after: ['observe-sun', 'observe-water'], notes: mapNotes });

  // Water.
  if (!shopping && rainOnly) add({ id: 'catchment', title: 'Set up rainwater catchment before anything else', why: 'With rain as your only water, garden size depends on what you can store. Start small.', lesson: 'water', load: 3, kind: 'build', after: ['base-map'], notes: ['Check local rules on collecting rainwater first.'] });
  if (!shopping && a.water.includes('well') && food) add({ id: 'well', title: 'Have your well water tested', why: 'Do this before you rely on the well for food crops. Your county health office or extension office can point you to a lab.', lesson: 'water', kind: 'safety' });

  // Soil.
  const soilNotes = [];
  if (flag('clay')) soilNotes.push('Heavy clay: never work it wet, and plan to add compost.');
  if (flag('sandy')) soilNotes.push('Sandy soil drains fast. Compost and mulch help it hold water.');
  add({
    id: 'soil-feel',
    title: shopping ? 'On each visit, feel-test the soil in three spots' : 'Feel-test your soil in three spots',
    why: 'Sand feels gritty, silt smooth, clay sticky. It takes ten minutes and tells you how your ground drains.',
    lesson: 'soil', kind: 'ground', needsThawedGround: true, notes: soilNotes,
  });
  if (!shopping) add({ id: 'soil-lab', title: 'Send a soil sample to a lab', why: 'A lab reports nutrients, pH and organic matter. Your state extension office usually offers low-cost tests.', lesson: 'soil', kind: 'ground', needsThawedGround: true, after: ['soil-feel'] });
  if (contam) {
    add({
      id: 'contam',
      title: shopping ? 'Ask for past land use and test the soil for contaminants before closing' : 'Test for lead and other contaminants before growing food',
      why: 'Your answers point to a possible history of lead or other contaminants. Test first, and keep kids off bare soil until you know.',
      lesson: 'contam', kind: 'safety', needsThawedGround: true, after: ['soil-feel'],
    });
  }
  if (contam && !shopping) banners.push({ heading: 'Test before you grow.', text: 'Until a lab says the soil is fine, grow in raised beds with purchased soil and keep children away from bare soil.' });
  if (rainOnly && !shopping) banners.push({ heading: 'Rain is your only water.', text: 'The size of your garden depends on how much you can store. Start with one bed.' });
  if (a.assumedZone) banners.push({ heading: 'Zone assumed.', text: 'You did not pick a hardiness zone, so this plan uses zone 6. Look yours up by ZIP and update your answers.', zoneLink: true });

  // Food growing: one bed, then the planting seasons.
  if (food && !shopping) {
    const bedWindow = [wrapMonth(last - 2), first];
    if (have('bed')) {
      add({ id: 'bed', title: 'Test and improve your existing bed', why: 'Start where ground is already ready. Feel-test it, add compost and cover it with mulch.', lesson: 'soil', kind: 'build', needsThawedGround: true, after: ['soil-feel', ...(contam ? ['contam'] : [])] });
    } else if (contam) {
      add({ id: 'bed', title: 'Build a raised bed with purchased soil', why: 'Until your test comes back, grow in a raised bed filled with clean, bought soil, not in the ground.', lesson: 'beds', load: 3, kind: 'build', needsThawedGround: true, window: bedWindow, after: ['base-map'] });
    } else if (a.budget === 'tiny') {
      add({ id: 'bed', title: 'Build a no-dig bed: cardboard, compost, mulch', why: 'Costs little and skips the heavy digging. Lay cardboard over grass, pile on compost, top with mulch.', lesson: 'beds', load: 2, kind: 'build', needsThawedGround: true, window: bedWindow, after: ['soil-feel', 'base-map'] });
    } else {
      add({ id: 'bed', title: 'Build one raised bed, about 4 by 8 feet', why: 'One bed you can reach across is easier to keep up than a big garden.', lesson: 'beds', load: 3, kind: 'build', needsThawedGround: true, window: bedWindow, after: ['soil-feel', 'base-map'], notes: beginner ? ['Start with one bed. Add more next year.'] : [] });
    }
    add({ id: 'plant-cool', title: 'Plant cool-season crops: lettuce, peas, radishes', why: 'These like cool soil and can go in before the last frost.', lesson: 'planting', load: 2, kind: 'plant', needsThawedGround: true, window: [wrapMonth(last - 1), wrapMonth(last + 1)], after: ['bed'] });
    add({ id: 'plant-warm', title: 'Plant warm-season crops: tomatoes, peppers, beans', why: 'Wait until after your last frost date.', lesson: 'planting', load: 2, kind: 'plant', needsThawedGround: true, window: [wrapMonth(last + 1), wrapMonth(first - 3)], after: ['bed'] });
    add({ id: 'plant-fall', title: 'Plant fall crops: spinach, kale, garlic', why: 'A second round while the soil is still warm.', lesson: 'planting', kind: 'plant', needsThawedGround: true, window: [wrapMonth(first - 2), first], after: ['bed'] });
    add({ id: 'rest-bed', title: 'Mulch and cover your bed for winter', why: 'Bare soil erodes and dries out. A mulch blanket protects it until spring.', lesson: 'soil', kind: 'ground', window: [first, wrapMonth(first + 1)], after: ['bed'] });
  }
  if (shopping && food) add({ id: 'practice', title: 'Practice now: grow a few crops in containers where you live', why: 'Learn the seasons on a small scale while you look for land.', lesson: 'planting', load: 2, kind: 'plant', window: [wrapMonth(last + 1), wrapMonth(first - 3)] });

  // Trees.
  if (goal('trees') && !shopping) {
    add({ id: 'trees-choose', title: 'Choose 2 or 3 fruit or nut trees that suit your zone', why: 'Pick varieties rated for your zone and for your sun. Your extension office has local lists.', lesson: 'trees', after: ['observe-sun'], phase: 2 });
    add({ id: 'trees-plant', title: 'Plant your first trees while they are dormant', why: 'Bare-root trees go in as soon as the soil can be worked.', lesson: 'trees', load: 3, kind: 'build', digs: true, needsThawedGround: true, window: [wrapMonth(last - 3), last], after: ['trees-choose', 'base-map'], phase: 2, notes: ['Keep trees out of wet spots. Water them deeply through the first summer.'] });
  }

  // Chickens: beginners learn first and get chicks next year.
  if (goal('chickens') && !shopping) {
    add({ id: 'chicken-rules', title: 'Check local rules for chickens', why: 'Zoning, HOA and community rules often limit or ban birds. Check before you buy anything.', lesson: 'chickens', kind: 'safety', phase: 1 });
    const coop = { id: 'coop', title: 'Build the coop and run', why: 'Predator-proof first. Everything else is easier after that.', lesson: 'chickens', load: 3, kind: 'build', digs: true, needsThawedGround: true, window: [wrapMonth(last - 1), wrapMonth(first - 2)], phase: 2 };
    if (beginner) {
      add({ id: 'chicken-learn', title: 'Learn chicken basics: housing, feed, predators, winter care', why: 'Know what a flock needs before you build for one.', lesson: 'chickens', after: ['chicken-rules'], phase: 2 });
      add({ ...coop, after: ['chicken-learn'] });
      later.push({ title: 'Bring home your first chicks next spring', why: 'Beginners do best finishing the coop and learning the basics first.' });
    } else {
      add({ ...coop, after: ['chicken-rules'] });
      add({ id: 'chicks', title: 'Bring home your first chicks', why: 'Have the coop ready before they arrive.', lesson: 'chickens', load: 2, kind: 'plan', window: [last, wrapMonth(last + 2)], after: ['coop'], phase: 2 });
    }
  }

  // Other goals.
  if (food && !shopping && !have('compost')) add({ id: 'compost', title: 'Start a compost pile', why: 'Compost feeds your beds for free and turns kitchen and yard waste into soil.', lesson: 'compost', kind: 'ground', needsThawedGround: true, after: ['soil-feel'], phase: 2 });
  if (goal('emergency')) add({ id: 'emergency', title: 'Map your water, gas and power shutoffs and set up water storage', why: 'Know where to shut things off and have water set aside before you need it.', lesson: 'emergency', load: 2, kind: 'safety', phase: 2 });
  if (goal('income')) {
    add({ id: 'selling', title: 'Check local rules for selling food', why: 'Cottage food laws and market permits differ by state and county.', lesson: 'selling', phase: 2 });
    later.push({ title: 'Test one product at a market stall', why: 'Sell one thing small before you plan around it.' });
  }
  if (goal('skills')) add({ id: 'skill', title: 'Pick one hands-on skill to practice this season', why: 'Choose something you can finish, like seed starting, pruning or building a compost bin.', phase: 2 });
  if ((goal('grocery') || goal('income') || goal('skills')) && food && !shopping) add({ id: 'log', title: 'Keep a harvest log: what, how much, when', why: 'Notes on yields and costs show what is worth growing and what a surplus is worth.', window: [wrapMonth(last + 3), first], after: ['plant-warm'], phase: 2 });

  // Everyone: review in the last month.
  add({ id: 'review', title: 'Review the year: what worked and what to change', why: 'Write it down while it is fresh. Year two starts from these notes.', fixedMonthIndex: 11, phase: 2 });

  return { tasks, later, banners, food, shopping };
}
