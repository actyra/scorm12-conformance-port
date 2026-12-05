var F = Java.type("org.apache.xerces.validators.datatype.DatatypeValidatorFactoryImpl");
var H = Java.type("java.util.Hashtable");
var U = Java.type("org.apache.xerces.utils.URI");
function out(l, v) { print(l + " => " + v); }
function val(v, label, s) { try { v.validate(s, null); out(label + " " + JSON.stringify(s), "ok"); } catch (e) { out(label + " " + JSON.stringify(s), e.getClass().getSimpleName() + ": " + JSON.stringify(String(e.getMessage()))); } }
var f = new F(); f.expandRegistryToFullSchemaSet();
var nn = f.getDatatypeValidator("nonNegativeInteger");
["-1e3", "-1E+3", "-5E-1", "-0.00", "-1234567E-15"].forEach(function (s) { val(nn, "nonNegativeInteger", s); });
var h = new H(); h.put("minInclusive", "1.5"); var dmin = f.createDatatypeValidator("dmin", f.getDatatypeValidator("decimal"), h, false);
["0.0000001", ".5", "-0.00", "1E-7", "-12E-8", "0E-9", "100E+2", "-0.000001"].forEach(function (s) { val(dmin, "dmin", s); });
["+5", "05", "2147483648", "-0", " 5", "\u0665"].forEach(function (m) {
  var hh = new H(); hh.put("maxLength", m);
  try { var v = f.createDatatypeValidator("m", f.getDatatypeValidator("string"), hh, false); val(v, "maxLength " + JSON.stringify(m), "abcdef"); }
  catch (e) { out("maxLength " + JSON.stringify(m), e.getClass().getSimpleName() + ": " + JSON.stringify(String(e.getMessage()))); }
});
["http://a:99999999999/x", "http://a:/x", "http://:80/x", "http://@/x", "http://a@/x"].forEach(function (s) {
  try { var x = new U(s); out("S " + s, "ok " + x.toString() + " port=" + x.getPort() + " host=" + x.getHost() + " ui=" + x.getUserinfo()); } catch (e) { out("S " + s, e.getClass().getSimpleName() + ": " + e.getMessage()); }
});
val(f.getDatatypeValidator("decimal"), "decimal", "\u0661\u0662");
val(f.getDatatypeValidator("decimal"), "decimal", "1\u00e9");
