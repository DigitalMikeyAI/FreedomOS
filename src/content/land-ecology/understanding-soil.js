/**
 * Seed article: Understanding Soil.
 * Marked `draft`; sources are `pending-verification` (no editorial review yet).
 */
export default {
  schemaVersion: 1,
  id: 'understanding-soil',
  slug: 'understanding-soil',
  title: 'Understanding Soil: Texture, Structure, and Biological Health',
  summary:
    'What soil actually is, how to feel its texture by hand, how structure affects water and roots, and simple low-cost ways to judge biological health.',
  primaryCategory: 'Land & Ecology',
  categories: ['Land & Ecology'],
  tags: ['soil', 'texture', 'structure', 'soil health', 'organic matter', 'biology'],
  topic: 'Soil Basics',
  experienceLevel: 'beginner',
  learningObjectives: [
    'Describe soil as a mix of mineral particles, organic matter, air, water, and living organisms.',
    'Estimate soil texture by hand using a simple feel test.',
    'Explain how soil structure affects drainage, air, and root growth.',
    'Use low-cost observations to judge biological health.',
    'Recognize when a lab test is worth the cost.',
  ],
  content: [
    {
      type: 'paragraph',
      text: 'Soil is not just dirt. It is a living system made of mineral particles, decomposed organic matter, air, water, and a vast population of organisms. Understanding three things — texture, structure, and biological life — explains most of how a soil behaves.',
    },
    { type: 'heading', text: 'Texture: the particle mix' },
    {
      type: 'paragraph',
      text: 'Texture is the proportion of sand, silt, and clay. Sand feels gritty and drains fast. Silt feels smooth or floury. Clay feels sticky and holds water and nutrients tightly. Most soils are a blend, and the blend drives how the soil drains and how often it needs water.',
    },
    {
      type: 'list',
      ordered: true,
      items: [
        'Take a small handful of moist (not soaking) soil.',
        'Rub it between your fingers: grittiness points to sand, smoothness to silt.',
        'Try to roll it into a thin ribbon: the longer the ribbon holds, the more clay.',
      ],
    },
    { type: 'heading', text: 'Structure: how particles clump' },
    {
      type: 'paragraph',
      text: 'Structure is how particles bind into crumbs and aggregates. Good structure leaves pore spaces that let water drain, air reach roots, and roots push through. Compacted or structureless soil sheds water from the surface and starves roots of air.',
    },
    {
      type: 'note',
      text: 'A simple check: gently break open a clump of moist soil. Crumbly aggregates and visible pore spaces are good signs. A dense, smeared, or plate-like break suggests compaction.',
    },
    { type: 'heading', text: 'Biological health' },
    {
      type: 'paragraph',
      text: 'Healthy soil is alive. Earthworms, fungal threads, a pleasant earthy smell, and visible plant roots and residue all point to active biology. Organic matter — decomposed leaves, roots, and compost — feeds that life and improves both texture behavior and structure over time.',
    },
    {
      type: 'list',
      items: [
        'Look for earthworms and other small soil life when you dig.',
        'Smell the soil: a fresh, earthy smell is a good sign; sour or rotten smells suggest poor drainage.',
        'Note how quickly surface residue and mulch break down.',
      ],
    },
    { type: 'heading', text: 'When to test' },
    {
      type: 'paragraph',
      text: 'Hand observation goes a long way, but a laboratory soil test is worth it before a large planting, when plants repeatedly fail, or when you suspect contamination. A lab can report nutrient levels, pH, and sometimes contaminants that you cannot see or feel.',
    },
  ],
  traditionalMethods: [
    {
      type: 'paragraph',
      text: 'Growers have long judged soil by feel and by the plants it supports. Which weeds thrive, how a spade turns the earth, and how the ground holds together in the hand were practical tests passed down well before laboratory analysis existed.',
    },
  ],
  modernMethods: [
    {
      type: 'paragraph',
      text: 'Laboratory soil tests quantify texture, pH, nutrients, and organic matter, and can screen for some contaminants. Public agricultural extension services and commercial labs offer affordable testing. Modern tests complement hand observation; they do not replace knowing your own ground.',
    },
  ],
  safetyConsiderations: [
    {
      type: 'list',
      items: [
        'Do not dig into buried utilities; check for marked lines before excavating.',
        'Keep any excavation shallow and the sides sloped; do not enter or undercut deep pits, which can collapse.',
        'Wash hands after handling soil, and have soil tested for contaminants before growing food on unfamiliar or formerly industrial ground.',
      ],
    },
  ],
  sources: [
    {
      title: 'Soil texture-by-feel method (public extension guidance)',
      author: null,
      url: null,
      verification: 'pending-verification',
    },
    {
      title: 'Introductory soil health indicators (public extension material)',
      author: null,
      url: null,
      verification: 'pending-verification',
    },
  ],
  relatedArticleIds: ['reading-your-land', 'introduction-to-permaculture'],
  relatedToolIds: [],
  contentVersion: 1,
  reviewStatus: 'draft',
  lastReviewedDate: null,
};
