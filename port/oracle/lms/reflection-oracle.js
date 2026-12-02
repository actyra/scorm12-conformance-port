/*
 * Oracle: what Java reflection sees on the ORIGINAL data model classes (testsuite.jar) that
 * org.adl.testsuite.rte.lms.TypeVerifier walks with getField / getMethod. Run under jjs (Java 8).
 *
 *   jjs -cp <testsuite.jar> oracle/lms/reflection-oracle.js -- <out.json>
 *
 * For each class: whether it has a public no-argument constructor; every public field
 * (Class.getFields(), inherited ones included) with its type and whether it is an array; and every
 * public method taking no arguments (Class.getMethods(), inherited ones included, Object's too) with
 * its return type and, for methods whose name starts with "get", which public field of a fresh
 * instance the call returns (the same object), or "(other)" for another value, or "(throws X)".
 */
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var Modifier = Java.type("java.lang.reflect.Modifier");

var args = arguments;
if (args.length < 1) {
  print("usage: jjs -cp testsuite.jar reflection-oracle.js -- <out.json>");
  exit(2);
}

var NAMES = [
  "org.adl.datamodels.SCODataVerifier",
  "org.adl.datamodels.Element",
  "org.adl.datamodels.cmi.CMICategory",
  "org.adl.datamodels.cmi.CMIComments",
  "org.adl.datamodels.cmi.CMICommentsFromLms",
  "org.adl.datamodels.cmi.CMICore",
  "org.adl.datamodels.cmi.CMIInteractionData",
  "org.adl.datamodels.cmi.CMIInteractionDataUtil",
  "org.adl.datamodels.cmi.CMIInteractions",
  "org.adl.datamodels.cmi.CMIInteractionsUtil",
  "org.adl.datamodels.cmi.CMILaunchData",
  "org.adl.datamodels.cmi.CMIObjectiveData",
  "org.adl.datamodels.cmi.CMIObjectives",
  "org.adl.datamodels.cmi.CMIObjectivesUtil",
  "org.adl.datamodels.cmi.CMIResponse",
  "org.adl.datamodels.cmi.CMIScore",
  "org.adl.datamodels.cmi.CMIStudentData",
  "org.adl.datamodels.cmi.CMIStudentPreference",
  "org.adl.datamodels.cmi.CMISuspendData",
  "org.adl.datamodels.cmi.CMITime"
];

function simpleType(c) {
  return String(c.isArray() ? c.getComponentType().getName() + "[]" : c.getName());
}

function fresh(cls) {
  try {
    var k = cls.getConstructor();
    return { ok: true, value: k.newInstance() };
  } catch (e) {
    // CMICategory(boolean) is how TypeVerifier makes its default; try that too
    try {
      var k2 = cls.getConstructor(java.lang.Boolean.TYPE);
      return { ok: true, value: k2.newInstance(true), via: "(boolean)" };
    } catch (e2) {
      return { ok: false, error: String(e) };
    }
  }
}

var out = {};
for (var i = 0; i < NAMES.length; i++) {
  var cls = java.lang.Class.forName(NAMES[i]);
  var inst = fresh(cls);
  var fields = {};
  var fs = cls.getFields();
  var fieldValues = [];
  for (var j = 0; j < fs.length; j++) {
    var f = fs[j];
    if (Modifier.isStatic(f.getModifiers())) continue;
    fields[String(f.getName())] = { type: simpleType(f.getType()), array: f.getType().isArray() };
    if (inst.ok) fieldValues.push({ name: String(f.getName()), value: f.get(inst.value) });
  }
  var methods = {};
  var ms = cls.getMethods();
  for (var m = 0; m < ms.length; m++) {
    var me = ms[m];
    if (me.getParameterTypes().length !== 0 || Modifier.isStatic(me.getModifiers())) continue;
    var name = String(me.getName());
    var entry = { returns: simpleType(me.getReturnType()), declaredBy: String(me.getDeclaringClass().getName()) };
    if (inst.ok && name.indexOf("get") === 0) {
      try {
        var r = me.invoke(inst.value);
        entry.gives = "(other)";
        if (r === null) entry.gives = "(null)";
        for (var k = 0; k < fieldValues.length; k++) {
          if (r !== null && fieldValues[k].value === r) { entry.gives = fieldValues[k].name; break; }
        }
      } catch (e) {
        var t = e;
        if (t.getCause && t.getCause() !== null) t = t.getCause();
        entry.gives = "(throws " + String(t.getClass ? t.getClass().getSimpleName() : e) + ")";
      }
    }
    methods[name] = entry;
  }
  out[NAMES[i]] = {
    constructible: inst.ok ? (inst.via || "()") : null,
    superclass: String(cls.getSuperclass().getName()),
    fields: fields,
    methods: methods
  };
}

// sorted keys, so the file is the same on every run
function sortKeys(o) {
  if (o === null || typeof o !== "object" || Array.isArray(o)) return o;
  var r = {};
  var ks = Object.keys(o).sort();
  for (var i = 0; i < ks.length; i++) r[ks[i]] = sortKeys(o[ks[i]]);
  return r;
}
var json = JSON.stringify({ jvm: String(java.lang.System.getProperty("java.version")), classes: sortKeys(out) }, null, 1);
Files.write(Paths.get(args[0]), new JString(json + "\n").getBytes("UTF-8"));
print("reflection oracle: " + NAMES.length + " classes written to " + args[0]);
