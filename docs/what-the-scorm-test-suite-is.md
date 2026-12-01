# The SCORM 1.2 Test Suite and Why We Ported It

An introduction for people new to SCORM, the ADL test suite, and this project.

## What SCORM is

Online courses and the systems that deliver them are usually made by different companies. A course might be built in one authoring tool and then run inside many different Learning Management Systems (LMSs), the systems that enroll learners, launch courses, and record results.

**SCORM** (Sharable Content Object Reference Model) is the set of rules that lets those pieces work together. It was published by **ADL** (Advanced Distributed Learning, an initiative of the US Department of Defense). Version 1.2 came out in 2001 and is still one of the most widely used versions.

SCORM 1.2 covers three things:

- **Packaging.** A course ships as a zip file with a manifest, `imsmanifest.xml`, that tells the LMS what is inside and which page to launch.
- **Run-time communication.** While a learner takes a course, the course talks to the LMS through a small JavaScript API that the LMS provides. The course calls functions such as `LMSInitialize`, `LMSGetValue`, `LMSSetValue`, `LMSCommit` and `LMSFinish` to read and save things like the learner's name, progress, score and bookmark.
- **Metadata.** Optional descriptions of the course (title, keywords, and so on) in a standard XML format.

The pieces of a course that talk to the LMS are called **SCOs** (Sharable Content Objects).

## What the test suite is

If every company reads the rules slightly differently, courses break: a score is not saved, a bookmark is lost, or the course never shows as complete. To prevent that, ADL published the **SCORM Version 1.2 Conformance Test Suite**. This project works with version 1.2.7, the "Self Test" edition.

It contains four tests:

| Test | What it checks |
|---|---|
| SCO Run-Time Environment | Does a course (SCO) call the run-time API correctly, in the right order, with valid data? The suite pretends to be an LMS and records every call. |
| LMS Run-Time Environment | Does an LMS provide the API correctly? The suite supplies test courses that the LMS runs, and they check the LMS's answers. |
| Content Package | Is a course's zip and `imsmanifest.xml` valid? |
| Metadata | Is the course's metadata XML valid? |

Each test produces a log and a verdict: conformant or non-conformant.

## Why people use it

- **Course authors and tool makers** run the SCO test to make sure their courses will work in any SCORM 1.2 LMS.
- **LMS vendors** run the LMS test to make sure any SCORM 1.2 course will work in their system.
- **Buyers and reviewers** use the results as evidence that a product follows the standard.
- **Troubleshooting.** When a course works in one LMS but not another, the suite's log shows exactly which call or value is wrong.

The suite itself notes that a passing self-test is not an official certification unless an ADL Certified Auditor ran it.

## Why the original suite is hard to use today

The suite was built for the browsers of 2001, and the technology it depends on has since been removed:

- **It needs Java applets.** The core of the suite is a Java applet inside the web pages. Modern browsers dropped Java applet support years ago. Internet Explorer is retired, and only Microsoft Edge's "IE mode" plus an old Oracle Java 8 runtime can still run it.
- **It needs security settings turned down.** Getting it to run takes four separate Windows, Edge and Java settings that relax security for local files (see the companion guide, *Running the Original Suite in Edge IE Mode*).
- **Its code signature is no longer trusted.** The applet is signed with an algorithm (MD5) that Java now rejects, so Java treats it as untrusted and blocks it unless told otherwise.
- **It only tests courses stored as local files.** The suite always opens a course from the computer's disk. Modern course players often load their own data files when they start, and the old browser engine refuses to do that from disk. When we tried a current course, the API calls worked but the screen stayed blank.
- **It is hard to automate.** It runs only by clicking through pages on a specially configured Windows machine, so it cannot be part of an automated build or test pipeline.
- **Its publisher is gone.** The ADL Initiative has been formally sunset, and its own archive says so: "The ADL Initiative has been formally sunset" ([adlnet.github.io/dodireference](https://adlnet.github.io/dodireference/), checked November 30, 2026). adlnet.gov no longer answers, so the original suite has no maintainer and no official download. This project keeps a copy of the original installer for that reason.

## What the port is

The port is a rewrite of the suite's test logic in modern TypeScript (JavaScript), with no Java and no third-party code at run time. It follows the original Java code statement by statement, including its known quirks, so that it reaches the same verdict and writes the same log messages as the original.

## What problems the port solves

- **It runs anywhere modern JavaScript runs.** No Internet Explorer, no Java plug-in, and no security settings to change.
- **It can test courses the way they are really delivered.** Courses can be served from a web server, as an LMS would serve them, instead of only from local files.
- **It can be automated.** Tests can run from the command line or in a build pipeline, not just by hand.
- **It keeps the original's results.** Because it reproduces the original's behavior and messages exactly, a result from the port means the same thing as a result from the original suite.
- **It is auditable.** Its equivalence to the original is checked by repeatable tests, described in the next section, not by trust.

## How we know the port matches the original

Each part of the port is checked against the original ADL code, which acts as the reference (the "oracle"):

- **117 test scenarios** of run-time API calls were run through the original Java code and through the port. Every call matched: return value, error, every log line, and the error code afterward.
- **9,092 direct checks** of the data-validation rules (formats for times, scores, vocabularies and so on) matched.
- **A live browser run.** The original suite was run in Edge IE mode with a test course that made 4,340 API calls. The port matched every call, including all 16,924 log messages.
- The comparison tools were checked too: when a difference was planted on purpose, they caught it.

## Where the project stands

| Part | Status |
|---|---|
| Data model and SCO Run-Time Environment test logic | Ported and verified against the original |
| Browser page for testing a course's SCO in a modern browser | Built and verified against the original (the harness page of the MCP server) |
| MCP server, so AI tools can check the courses they write | Built and verified |
| LMS Run-Time Environment test | Planned |
| Content Package test | In progress: the manifest check and the check of an unzipped package (its meta-data and its list of SCOs) are ported and verified against the original; and so is the check of a zip file, which unzips the course the way the original does on Windows; none of it is usable yet |
| Metadata test | In progress: ported and verified against the original; not usable in the checker or the MCP server yet |

## Words used in this document

| Term | Meaning |
|---|---|
| ADL | Advanced Distributed Learning, the US Department of Defense initiative that publishes SCORM |
| LMS | Learning Management System: the system that launches courses and records results |
| SCO | Sharable Content Object: a part of a course that talks to the LMS |
| API | The set of functions the LMS provides and the course calls |
| Conformance | Following the SCORM rules closely enough that courses and LMSs work together |
| Applet | A small Java program embedded in an old-style web page |
| Port | A rewrite of a program for a different technology that keeps its behavior |
| Oracle | The original program used as the reference for checking the port |

---

Questions: hello@actyra.com · +1 (407) 222-5432 · https://actyra.com
