Two ways to check a SCORM 1.2 course with the ported SCO Run-Time Environment test of the ADL SCORM 1.2
Conformance Test Suite 1.2.7. Both give the same verdicts and messages as the original.

**No install: the web page.** Open https://actyra.github.io/scorm12-conformance-port/modern/, choose the course's .zip,
click Start test, go through the course, then click End course and show results. The course runs inside your
browser tab and is not uploaded.

**Let Claude check it: the Claude Desktop extension.** Download `scorm12-conformance-__VERSION__.mcpb` below and
double-click it; Claude Desktop asks to install it. Then ask Claude to check a course and give it the path of the
.zip or folder. The test page opens in your browser: go through the course, press End SCO, and tell Claude you
are done.

SHA-256 of `scorm12-conformance-__VERSION__.mcpb`: `__SHA256__`

This bundle was built and checked by the Release workflow from this tag: the official `mcpb` tool unpacked it,
the server was started as its manifest says, and headless Chrome ran the 4,340-call replay of the original suite's
live run (0 differences) and the test courses against it.

Not ported: the Content Package, Meta-data and LMS Run-Time Environment tests.

Contact: hello@actyra.com, +1 (407) 222-5432, https://actyra.com
