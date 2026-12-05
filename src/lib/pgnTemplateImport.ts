import { normalizeTopicKey } from "@/lib/assignmentAutomation";

type TemplateLike = {
  _id?: unknown;
  title?: string;
  course?: unknown;
  courseName?: string;
  source?: { kind?: string } | null;
};

function idOf(value: any) {
  return value?._id?.toString?.() ?? value?.toString?.() ?? "";
}

/**
 * The full template that already serves this topic in this course, if any.
 *
 * "Import HW PGNs" builds a puzzles-only template for every homework PGN in the
 * library. Its course id makes it outrank an uploaded template that carries
 * only the course name, so auto-assign would hand students the puzzles alone in
 * place of the full homework. A topic that already has its own template in the
 * same course is therefore left to that template.
 */
export function fullTemplateForTopic(
  templates: TemplateLike[],
  course: { _id?: unknown; name?: string } | null | undefined
): TemplateLike | undefined {
  if (!course) return undefined;
  const courseId = idOf(course._id);
  const courseName = normalizeTopicKey(course.name || "");
  return templates.find((template) => {
    if (template.source?.kind === "pgn_import") return false;
    const templateCourse = idOf(template.course);
    if (templateCourse && courseId) return templateCourse === courseId;
    return Boolean(courseName) && normalizeTopicKey(template.courseName || "") === courseName;
  });
}
