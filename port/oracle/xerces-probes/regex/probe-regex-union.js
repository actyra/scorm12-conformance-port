// jjs probe (2026-11-30): XML Schema mode union branches must reach the end of the target (UNION: ret == con.length).
var RE = Java.type("org.apache.xerces.utils.regex.RegularExpression");
var cases = [["([a]|[a]-[b])", "a-b"], ["([a]|[a]-[b])", "a"], ["([a]|[a]-[b])", "a-"],
             ["([a-z]|[a-z][0-9])", "b7"], ["[a-z]([0-9]|[0-9]-)", "a1-"], ["x([a-z]|[a-z]-)*y", "xa-b-y"]];
for (var i = 0; i < cases.length; i++) {
  var r;
  try { r = new RE(cases[i][0], "X").matches(cases[i][1]); } catch (e) { r = "THROW " + e.getClass().getName() + ": " + e.getMessage(); }
  print(JSON.stringify([cases[i][0], cases[i][1], r]));
}
