// Java 8 charset names/aliases for the four decoders JavaIO.ts implements, and InputStreamReader decoding
// of a few byte sequences (REPLACE on malformed input, as InputStreamReader does).
var Charset = Java.type("java.nio.charset.Charset");
var ISR = Java.type("java.io.InputStreamReader");
var BAIS = Java.type("java.io.ByteArrayInputStream");
["ISO-8859-1", "US-ASCII", "windows-1252", "UTF-16", "UTF-16BE", "UTF-16LE"].forEach(function (n) {
  var cs = Charset.forName(n);
  var al = [];
  var it = cs.aliases().iterator();
  while (it.hasNext()) al.push(it.next());
  al.sort();
  print(cs.name() + ": " + al.join(","));
});
function esc(s) {
  var o = "";
  for (var i = 0; i < s.length; i++) { var h = s.charCodeAt(i).toString(16); while (h.length < 4) h = "0" + h; o += "\\u" + h; }
  return o;
}
function dec(hex, cs) {
  var bytes = Java.to(new Array(hex.length / 2), "byte[]");
  for (var i = 0; i < hex.length; i += 2) { var v = parseInt(hex.substr(i, 2), 16); bytes[i / 2] = v > 127 ? v - 256 : v; }
  var r = new ISR(new BAIS(bytes), cs);
  var s = "";
  var c;
  while ((c = r.read()) !== -1) s += String.fromCharCode(c);
  print(cs + " " + hex + " -> " + esc(s));
}
dec("feff00410042", "UTF-16");
dec("fffe41004200", "UTF-16");
dec("00410042", "UTF-16");
dec("0041d800", "UTF-16");
dec("0041d8000042", "UTF-16");
dec("0041dc000042", "UTF-16");
dec("0041fffe0042", "UTF-16");
dec("004100", "UTF-16");
dec("0041feff0042", "UTF-16");
dec("d83dde00", "UTF-16");
dec("80818d8f909d9fff", "windows-1252");
dec("41e97f80ff", "US-ASCII");
dec("41e97f80ff", "ISO8859_1");
dec("41e9", "ASCII");
dec("41e9", "Cp1252");
