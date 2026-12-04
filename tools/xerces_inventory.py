"""Which Xerces messages the Content Package golden data contains, by source.

Every well-formedness or schema error the original reports is a Xerces 1.x message. This maps each one
in port/oracle/cp-golden.json to the message-table entry it was formatted from (read from
legacy/testsuite.jar by tools/xerces_tables.js), or, for text Xerces builds in code rather than from a
table, to its shape with the quoted values replaced by X. The result is the list of message kinds the
port must reproduce word for word; any other Xerces message is not covered by the corpus.

Usage (from the repository root; needs a Java 8 jjs):
    python -I tools/xerces_inventory.py [--jjs PATH] > port/oracle/cp-xerces-inventory.txt
"""
import collections
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JJS = "C:/Program Files/Java/jre1.8.0_491/bin/jjs.exe"
if "--jjs" in sys.argv:
    JJS = sys.argv[sys.argv.index("--jjs") + 1]

tables = json.loads(subprocess.run(
    [JJS, "-cp", os.path.join(ROOT, "legacy", "testsuite.jar"), os.path.join(ROOT, "tools", "xerces_tables.js")],
    check=True, capture_output=True, text=True, encoding="utf-8").stdout)


def to_regex(template):
    """A table template as a regex. Templates with arguments go through java.text.MessageFormat, where ''
    is a literal quote; templates without arguments are printed as they are."""
    has_args = re.search(r"\{\d\}", template) is not None
    out, i = "", 0
    while i < len(template):
        if has_args and template.startswith("''", i):
            out += re.escape("'")
            i += 2
            continue
        m = re.match(r"\{\d\}", template[i:])
        if m:
            out += "(.*?)"
            i += len(m.group(0))
            continue
        out += re.escape(template[i])
        i += 1
    return re.compile("^" + out + "$", re.S)


REGEXES = [(k, to_regex(v)) for k, v in sorted(tables.items())]
# templates that wrap another message: the wrapped text is classified too
WRAPPERS = ("XMLMessages.MSG_GENERIC_SCHEMA_ERROR", "SchemaMessages.DatatypeError")
# makeReadyForPrint escaping, undone in reverse order
UNESCAPE = [("\\\\", "\\"), ("&#39;", "'"), ("&#93;", "]"), ("&#91;", "["), ("&gt;", ">"), ("&lt;", "<"), ("&quot;", '"'), ("&amp;", "&")]
# the driver's own fixed lines in the same sections, which are not Xerces messages
FIXED = {"The manifest instance is NOT well-formed", "The manifest instance is NOT valid", "The manifest is NOT valid!"}


def unescape(m):
    for a, b in UNESCAPE:
        m = m.replace(a, b)
    return m


def classify(m):
    for key, rx in REGEXES:
        hit = rx.match(m)
        if hit:
            return key + " > " + classify(hit.group(1)) if key in WRAPPERS else key
    shape = re.sub(r'"[^"]*"', '"X"', m)
    shape = re.sub(r"'[^']*'", "'X'", shape)
    shape = re.sub(r"\[[^\]]*\]", "[X]", shape)
    shape = re.sub(r"Grammar with uri: \S+ ,", "Grammar with uri: X ,", shape)
    return "in code: " + shape


kinds = collections.OrderedDict()
golden = json.load(open(os.path.join(ROOT, "port", "oracle", "cp-golden.json"), encoding="utf-8"))
for case in golden:
    section = None
    for kind, message in case["log"] or []:
        if message == "Testing the manifest for Well-Formedness":
            section = "well-formedness"
        elif message == "Testing the manifest for validity against the controlling documents":
            section = "schema"
        elif message == "Testing the manifest for minimum conformance":
            section = None
        elif kind == 3 and section and message not in FIXED:
            entry = kinds.setdefault((section, classify(unescape(message))), [0, case["id"]])
            entry[0] += 1

print(f"{len(tables)} templates in the Xerces message tables; {len(kinds)} message kinds in {len(golden)} golden cases")
print("lines  section          source  [first case]")
for (section, source), (count, first) in kinds.items():
    print(f"{count:5}  {section:<15}  {source}  [{first}]")
