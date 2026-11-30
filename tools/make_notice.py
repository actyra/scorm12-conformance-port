"""Builds NOTICE: a written header plus ADL's license section copied verbatim from the original ReadMe.

Usage (from the repository root):
    python -I tools/make_notice.py legacy/SCORM1_2_TestSuite1_2_7ST_ReadMe.htm NOTICE
"""
import html
import re
import sys
import textwrap

readme, out = sys.argv[1], sys.argv[2]
raw = open(readme, encoding="cp1252", errors="strict").read()
text = re.sub(r"<[^>]+>", " ", raw)
text = html.unescape(text).replace(chr(160), " ")
text = re.sub(r"\s+", " ", text)

start = text.index("VI. License The Advanced Distributed Learning")
end = text.index("Back to the Installation Instructions", start)
section = text[start:end].strip()

adl_end = section.index("This product includes software developed by the Apache")
adl = section[: adl_end].strip()
apache = section[adl_end:].strip()

# The Apache license is a C-style comment block whose lines are separated by <br /> in the HTML:
# take it from the raw HTML so the original line structure is kept exactly.
intro = apache[: apache.index("/*")].strip()
block_start = raw.index("/*<br")
block_end = raw.index("*/", block_start) + 2
lines = []
for part in re.split(r"<br\s*/?>", raw[block_start:block_end], flags=re.I):
    line = html.unescape(re.sub(r"<[^>]+>", "", part)).replace(chr(160), " ")
    line = re.sub(r"[ \t]*\n[ \t]*", " ", line.strip("\r\n")).rstrip()
    lines.append(line)
apache_lines = intro + "\n\n" + "\n".join(lines)

HEADER = """NOTICE

This repository contains two kinds of material under different terms.

1. Material written for this project: everything outside legacy/, including the TypeScript port in
   port/, the MCP server, the tests, the oracle scripts and the documentation. Copyright (c) 2026 Actyra.
   Released under the MIT License (see LICENSE).

   The port reproduces the behavior and the log messages of the ADL SCORM Version 1.2 Conformance Test
   Suite 1.2.7 (Self Test). It was written by reading the original's Java code, recovered from
   testsuite.jar, and is checked against that code by the oracle scripts in port/oracle/. The message
   texts it reproduces, and the recorded outputs in port/oracle/ (golden JSON and the live record), come
   from the original software.

2. The original ADL software in legacy/: the installer CTS1_2_7STSetup.exe, testsuite.jar and
   SCORM1_2_TestSuite1_2_7ST_ReadMe.htm. These are unmodified copies, redistributed under the ADL
   license reproduced below (its redistribution condition requires this notice and license to appear on
   all copies). testsuite.jar also contains Apache Xerces, under the Apache Software License 1.1, also
   reproduced below. Both texts are copied verbatim from the original ReadMe, section VI.

The ADL Initiative has been formally sunset ("The ADL Initiative has been formally sunset.",
https://adlnet.github.io/dodireference/, checked 2026-11-30). These files are kept so the original
remains available for verification and preservation. See legacy/README.md.

----------------------------------------------------------------------------------------------------
ADL license (verbatim from SCORM1_2_TestSuite1_2_7ST_ReadMe.htm, section VI)
----------------------------------------------------------------------------------------------------
"""

APACHE_HEADER = """
----------------------------------------------------------------------------------------------------
Apache Software License 1.1 for the Apache Xerces code in testsuite.jar (verbatim from the same section)
----------------------------------------------------------------------------------------------------
"""

body = HEADER + "\n" + textwrap.fill(adl, width=100, break_on_hyphens=False) + "\n" + APACHE_HEADER + "\n" + apache_lines.strip() + "\n"
open(out, "w", encoding="utf-8", newline="\n").write(body)
print("ADL section chars:", len(adl), "| Apache section chars:", len(apache))
