/**
 * The stand-in LMS's page (bundled to harness.js by web/verify/lms-e2e.ts). It exposes window.API (the
 * runtime's adapter), reads each course's imsmanifest.xml, and launches its items in the frame "sco", one
 * at a time and in manifest order, as an LMS with automatic sequencing would.
 *
 * The run's driver plays the tester: it calls window.harness.next() when a SCO says "Please launch the
 * next SCO", and relaunch() when sco04 says "log out of the LMS, then return to this SCO".
 *
 * ?faults=a,b turns on runtime fault switches (runtime.ts FAULTS); an unknown name stops the page.
 */
import { FAULTS, StandInLms, type Fault, type ItemSpec, type Learner } from "./runtime.ts";

const ADLCP = "http://www.adlnet.org/xsd/adlcp_rootv1p2";

export interface CourseItem extends ItemSpec {
  title: string;
  href: string;
}

interface Course {
  id: string;
  base: string;
  items: CourseItem[];
}

/**
 * The wizard's steps 3 and 4: Joe Student takes Course I for credit, Mary Learner Course II for no-credit in
 * browse mode. x1 and x2 are the port's extra-checks course (web/verify/lms-extra-e2e.ts), taken in normal
 * mode and, to see it refused, in browse mode.
 */
export const LEARNERS: Record<string, Learner> = {
  c1: { id: "JOE-STUDENT-01", name: "Student, Joe", credit: "credit", lessonMode: "normal" },
  c2: { id: "MARY-LEARNER-01", name: "Learner, Mary", credit: "no-credit", lessonMode: "browse" },
  x1: { id: "EXTRA-NORMAL-01", name: "Normal, Extra", credit: "credit", lessonMode: "normal" },
  x2: { id: "EXTRA-BROWSE-01", name: "Browse, Extra", credit: "credit", lessonMode: "browse" },
};

const params = new URLSearchParams(location.search);
const faultNames = (params.get("faults") ?? "").split(",").filter((f) => f !== "");
const unknown = faultNames.filter((f) => !(f in FAULTS));
if (unknown.length > 0) throw new Error("Unknown fault switch: " + unknown.join(", "));
const faults = new Set(faultNames as Fault[]);

const lms = new StandInLms(faults);
(window as unknown as { API: unknown }).API = lms.adapter();

const frame = document.getElementById("sco") as HTMLIFrameElement;
const menu = document.getElementById("menu") as HTMLOListElement;
const status = document.getElementById("status") as HTMLSpanElement;

let course: Course | null = null;
let index = -1;
let learner: Learner | null = null;

const child = (el: Element, name: string): string => {
  for (const c of Array.from(el.children)) if (c.namespaceURI === ADLCP && c.localName === name) return (c.textContent ?? "").trim();
  return "";
};

/** The default organization's items that reference a resource, in document order, with their adlcp values. */
function parseManifest(xml: string, base: string): CourseItem[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) throw new Error("The manifest at " + base + " is not well formed");
  const orgs = doc.getElementsByTagNameNS("*", "organizations")[0];
  const def = orgs?.getAttribute("default");
  const org = Array.from(doc.getElementsByTagNameNS("*", "organization")).find((o) => o.getAttribute("identifier") === def)
    ?? doc.getElementsByTagNameNS("*", "organization")[0];
  if (!org) throw new Error("No organization in the manifest at " + base);
  const resources = new Map<string, Element>();
  for (const r of Array.from(doc.getElementsByTagNameNS("*", "resource"))) resources.set(r.getAttribute("identifier") ?? "", r);
  const items: CourseItem[] = [];
  for (const item of Array.from(org.getElementsByTagNameNS("*", "item"))) {
    const ref = item.getAttribute("identifierref");
    if (!ref) continue;
    const res = resources.get(ref);
    const href = res?.getAttribute("href");
    if (!href) throw new Error(`Item ${item.getAttribute("identifier")} names resource ${ref}, which has no href`);
    const title = Array.from(item.children).find((c) => c.localName === "title")?.textContent?.trim() ?? "";
    items.push({
      id: item.getAttribute("identifier") ?? "",
      title,
      href: href + (item.getAttribute("parameters") ?? ""),
      launchData: child(item, "datafromlms"),
      masteryScore: child(item, "masteryscore"),
      maxTimeAllowed: child(item, "maxtimeallowed"),
      timeLimitAction: child(item, "timelimitaction"),
    });
  }
  return items;
}

function render(): void {
  menu.replaceChildren(
    ...(course?.items ?? []).map((it, i) => {
      const li = document.createElement("li");
      li.textContent = it.title || it.id;
      if (i === index) li.className = "current";
      return li;
    }),
  );
  status.textContent = course && learner ? `${learner.name} (${learner.id}) in ${course.id}, item ${index + 1} of ${course.items.length}` : "";
}

/** Unloads the SCO on screen first, so its unload handler's LMSFinish ends its own launch, not the next. */
function unload(): Promise<void> {
  return new Promise((resolve) => {
    if (frame.src === "about:blank" || frame.src === "") return resolve();
    frame.addEventListener("load", () => resolve(), { once: true });
    frame.src = "about:blank";
  });
}

async function launch(i: number): Promise<void> {
  if (!course || !learner) throw new Error("No course started");
  await unload();
  index = i;
  const item = course.items[i]!;
  lms.launch(course.id, learner, item);
  frame.src = course.base + item.href;
  render();
}

const harness = {
  faults: [...faults],
  lms,
  LEARNERS,
  /** Loads a course's manifest and launches its first item for the learner enrolled in it. */
  async start(courseId: string): Promise<CourseItem[]> {
    const base = `${courseId}/`;
    const res = await fetch(base + "imsmanifest.xml", { cache: "no-store" });
    if (!res.ok) throw new Error(`${base}imsmanifest.xml: HTTP ${res.status}`);
    const items = parseManifest(await res.text(), base);
    course = { id: courseId, base, items };
    learner = LEARNERS[courseId] ?? null;
    if (!learner) throw new Error("No learner is enrolled in " + courseId);
    await launch(0);
    return items;
  },
  /** The next item; false when the course has none left. */
  async next(): Promise<boolean> {
    if (!course || index + 1 >= course.items.length) return false;
    await launch(index + 1);
    return true;
  },
  /** The same item again, as when the learner logs out and comes back to it. */
  async relaunch(): Promise<void> {
    await launch(index);
  },
  /** Ends the launch on screen (the learner leaves the course). */
  async leave(): Promise<void> {
    await unload();
  },
  state() {
    const item = course && index >= 0 ? course.items[index]! : null;
    return {
      course: course?.id ?? null,
      index,
      item: item?.id ?? null,
      learner: learner?.id ?? null,
      adapter: lms.state,
      launches: item && learner ? lms.launchCount(course!.id, learner.id, item.id) : 0,
      calls: lms.calls.length,
    };
  },
};
(window as unknown as { harness: typeof harness }).harness = harness;
render();
