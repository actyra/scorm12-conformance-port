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

This repository contains three kinds of material under different terms.

1. Material written for this project: everything outside legacy/ except the files listed in 3 and 4,
   including the TypeScript port in port/, the MCP server, the tests, the oracle scripts and the
   documentation. Copyright (c) 2026 Actyra. Released under the MIT License (see LICENSE).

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

3. Files from the original installer kept outside legacy/ because the Content Package port and its
   oracle use them directly. Unmodified copies, each folder with a SHA256SUMS list:
   - port/cp/xsd/: the SCORM 1.2 schema files installed in the suite's xml/xsd folder (and on the
     Desktop). Three are IMS Global Learning Consortium files: imscp_rootv1p1p2.xsd ("Copyright (c) 2001
     IMS GLC, Inc."), imsmd_rootv1p2p1.xsd (IMS meta-data 1.2, "edited by Thomas Wason") and ims_xml.xsd
     ("edited by Thomas Wason IMS Global Learning Consortium, Inc."). They carry no license terms of
     their own. They are the standard schema files that SCORM 1.2 content packages include.
     adlcp_rootv1p2.xsd is ADL's, under the ADL license below.
   - port/oracle/cp/seeds/: ADL's sample courses LMSTestCourse01.zip and LMSTestCourse02.zip, installed
     in the suite's TestSuite/LMSRTE/Courses folder, under the ADL license below.

4. port/src/cp/xerces/: a TypeScript translation of part of Apache Xerces-J 1.4.4, the XML parser
   inside testsuite.jar, made so the Content Package port reports XML errors exactly as the original
   does. Translated from the Apache source release Xerces-J-src.1.4.4.zip
   (https://archive.apache.org/dist/xml/xerces-j/, SHA256
   a5701c465f8728e92d2911a54041445ebb7212f2d21683228577e76bce19dc1d), whose files carry "Copyright (c)
   1999-2001 The Apache Software Foundation" (years vary by file) and note that Xerces "was originally
   based on software copyright (c) 1999, International Business Machines, Inc.". Each translated file
   names the Java file it comes from. Under the Apache Software License 1.1 reproduced below. This
   product includes software developed by the Apache Software Foundation (http://www.apache.org/).

The ADL Initiative has been formally sunset ("The ADL Initiative has been formally sunset.",
https://adlnet.github.io/dodireference/, checked 2026-11-30). These files are kept so the original
remains available for verification and preservation. See legacy/README.md.

----------------------------------------------------------------------------------------------------
ADL license (verbatim from SCORM1_2_TestSuite1_2_7ST_ReadMe.htm, section VI)
----------------------------------------------------------------------------------------------------
"""

APACHE_HEADER = """
----------------------------------------------------------------------------------------------------
Apache Software License 1.1 for the Apache Xerces code in testsuite.jar and its translation in
port/src/cp/xerces/ (verbatim from the same section)
----------------------------------------------------------------------------------------------------
"""

body = HEADER + "\n" + textwrap.fill(adl, width=100, break_on_hyphens=False) + "\n" + APACHE_HEADER + "\n" + apache_lines.strip() + "\n"
open(out, "w", encoding="utf-8", newline="\n").write(body)
print("ADL section chars:", len(adl), "| Apache section chars:", len(apache))
