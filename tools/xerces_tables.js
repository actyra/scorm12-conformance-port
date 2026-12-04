/*
 * Prints the message tables of the Xerces 1.x bundled in legacy/testsuite.jar as JSON: {"Table.Key": template}.
 * Read straight from the classes (their public CONTENTS arrays), so nothing decompiled is involved.
 *
 *   jjs -cp legacy/testsuite.jar tools/xerces_tables.js
 */
var out = {};
["XMLMessages", "SchemaMessages", "DatatypeMessages", "ImplementationMessages", "ExceptionMessages"].forEach(function (t) {
  var rows = Java.type("org.apache.xerces.msg." + t).CONTENTS;
  for (var i = 0; i < rows.length; i++) out[t + "." + String(rows[i][0])] = String(rows[i][1]);
});
print(JSON.stringify(out));
