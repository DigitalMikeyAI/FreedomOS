/**
 * FreedomOS - Lessons the plan points to.
 *
 * Each lesson has a plan-owned label. `slug` names the library article meant
 * to teach it, if one is being written. The plan never shows a draft
 * article's own title: a lesson is "published" only when the public catalog
 * (built by reader-projection.js from authorizePublication()) contains its
 * article. Otherwise it is "in review" (an article is named) or "planned".
 */

export const LESSONS = Object.freeze({
  reading: { label: 'Lesson: watching sun and water on your land', slug: 'reading-your-land' },
  permaculture: { label: 'Lesson: permaculture basics', slug: 'introduction-to-permaculture' },
  soil: { label: 'Lesson: soil basics', slug: 'understanding-soil' },
  contam: { label: 'Lesson: testing soil for lead and other contaminants' },
  beds: { label: 'Lesson: building your first bed' },
  compost: { label: 'Lesson: compost basics' },
  planting: { label: 'Lesson: cool- and warm-season crops' },
  trees: { label: 'Lesson: choosing and planting fruit trees' },
  chickens: { label: 'Lesson: keeping chickens' },
  water: { label: 'Lesson: rainwater and well water' },
  emergency: { label: 'Lesson: emergency water and shutoffs' },
  selling: { label: 'Lesson: selling what you grow' },
  land: { label: 'Lesson: evaluating land before you buy' },
});

/**
 * Status of a lesson for display.
 *
 * @param {string} lessonId key of LESSONS
 * @param {{getBySlug(slug: string): object|undefined}|null} [publicCatalog]
 *   the PUBLIC catalog only; never pass the editorial catalog here
 * @returns {{status:'published'|'review'|'planned', label:string, slug?:string}}
 */
export function lessonStatus(lessonId, publicCatalog = null) {
  const lesson = LESSONS[lessonId];
  if (!lesson) throw new RangeError(`Unknown lesson "${lessonId}"`);
  const article = lesson.slug ? publicCatalog?.getBySlug(lesson.slug) : undefined;
  if (article) return { status: 'published', label: article.title, slug: article.slug };
  return { status: lesson.slug ? 'review' : 'planned', label: lesson.label };
}
