/*
 * Ground truth for the three Java platform calls the Content Package test's file checks rest on, taken
 * from a Java 8 JRE on Windows with file.encoding=Cp1252 (the original's setting) and written as
 * oracle/cp-platform-golden.json, which test/cp-port.test.ts replays against src/cp/platform.ts:
 *
 *   - java.net.URLDecoder.decode(String): result as UTF-16 code units, or the exception
 *   - new java.net.URL(String): getProtocol(), or the exception
 *   - new java.io.File(path).isFile(), for paths into a small package laid out in a temp folder
 *
 * Usage (jjs ships with Java 8):
 *   jjs -J-Dfile.encoding=Cp1252 oracle/cp-platform-oracle.js -- oracle/cp-platform-golden.json
 */
var URLDecoder = Java.type("java.net.URLDecoder");
var URL = Java.type("java.net.URL");
var JFile = Java.type("java.io.File");
var Files = Java.type("java.nio.file.Files");
var Paths = Java.type("java.nio.file.Paths");
var JString = Java.type("java.lang.String");
var UTF8 = Java.type("java.nio.charset.StandardCharsets").UTF_8;

function units(s) {
  var a = [];
  for (var i = 0; i < s.length; i++) a.push(s.charCodeAt(i));
  return a;
}
function failure(e) {
  return String(e.getClass().getName()) + ": " + String(e.getMessage());
}

var decode = ["a+b", "a%20b", "%41%42", "%e9", "%E2%82%AC", "%c3%a9", "%+1", "%-1", "%1", "%", "a%2", "%zz", "%1g", "100%", "%%41", "%81", "%2B+%2b", "sco%201.htm", "x%3Fy%23z"];
var urls = [
  "http://x/a", "HTTP://x", " http://x ", "url:http://x", "file:///c:/a", "mailto:a@b", "ftp://h/p", "jar:http://x/a.jar!/b", "jar:http://x/a.jar",
  "jar:nope!/b", "gopher://x", "foo:bar", "sco.htm", "/abs", "c:/dir/a.htm", "http://h:80/", "http://h:x/", "http://h:-5/", "http://h:/", "http://[::1]/",
  "http://[zz]/", "http://[::1]x/", "https://a@b:8/", "netdoc:x", "#frag", "http://h:99999999999/", "1http://x", "h+t.p-x://y", "http:", "a/b:c",
  "http://[1:2:3:4:5:6:7:8]/", "http://[1::2::3]/", "http://[::ffff:1.2.3.4]/", "http://[1:2:3:4:5:6:7]/", "https://example.com/sco.htm?x=1#y",
];

// a package in a temp folder; paths are probed relative to it
var root = Files.createTempDirectory("cp-platform-oracle").toFile();
var made = ["a.htm", "Sub/b.htm", "sub dir/c.htm", "d.e.htm", "x/y/z.js"];
for (var m = 0; m < made.length; m++) {
  var f = new JFile(root, made[m].replace(/\//g, "\\"));
  f.getParentFile().mkdirs();
  Files.write(f.toPath(), new JString("x").getBytes(UTF8));
}
var probes = [
  "a.htm", "A.HTM", "a.htm.", "a.htm..", "a.htm ", "a.htm. .", "./a.htm", "Sub/../a.htm", "../a.htm", "Sub/b.htm", "sub/B.htm", "Sub\\b.htm", "Sub//b.htm",
  "Sub/b.htm/", "Sub", "Sub/", "sub dir/c.htm", "sub dir /c.htm", "sub dir./c.htm", "d.e.htm", "x/y/z.js", "x/y/../y/z.js", "a?.htm", "a*.htm", "a<b", "a|b",
  "a\"b", "a:b", "nope.htm", "", "x", "x/y", "a.htm/.", "Sub/./b.htm",
];

var out = { decode: [], url: [], isFile: [] };
for (var i = 0; i < decode.length; i++) {
  try { out.decode.push({ in: decode[i], units: units(String(URLDecoder.decode(decode[i]))) }); }
  catch (e) { out.decode.push({ in: decode[i], error: failure(e) }); }
}
for (var j = 0; j < urls.length; j++) {
  try { out.url.push({ in: urls[j], protocol: String(new URL(urls[j]).getProtocol()) }); }
  catch (e) { out.url.push({ in: urls[j], error: failure(e) }); }
}
var base = String(root.getPath()) + "\\";
for (var k = 0; k < probes.length; k++) out.isFile.push({ files: made, path: probes[k], isFile: new JFile(base + probes[k]).isFile() });

Files.write(Paths.get(arguments[0]), new JString(JSON.stringify(out, null, 1) + "\n").getBytes(UTF8));
print("cp-platform-oracle: " + out.decode.length + " decode, " + out.url.length + " url, " + out.isFile.length + " isFile cases");
