var RE = Java.type("org.apache.xerces.utils.regex.RegularExpression");
function t(f) { try { print(f()); } catch (e) { print("THROW " + e.getClass().getName() + ": " + e.getMessage()); } }
t(function () { return new RE(null, "X"); });
t(function () { return new RE("[a-z]+", "X").matches(null); });
var re = new RE("([a-zA-Z]{2}|[iI]-[a-zA-Z]+|[xX]-[a-zA-Z]+)(-[a-zA-Z]+)*", "X");
var seq = ["en", "not a language", "en-US", "", "x-", "i-navajo", "e"];
var out = [];
for (var i = 0; i < seq.length; i++) out.push(re.matches(seq[i]));
print("shared " + out.join(","));
t(function () { return new RE("[a-z]{1,", "X").matches("a"); });
t(function () { return new RE("[a-z]{12345678901}", "X").matches("a"); });
t(function () { return new RE("[a-z]{3,1}", "X").matches("abcd"); });
t(function () { return new RE("[a-z]{0,}", "X").matches(""); });
t(function () { return new RE("([a-z]*)*", "X").matches("ab"); });
t(function () { return new RE("[a--]", "X").matches("a"); });
t(function () { return new RE("[ab-]x", "X").matches("-x"); });
t(function () { return new RE("(?#c)a", "X").matches("a"); });
t(function () { return new RE("(?<x", "X").matches("a"); });
t(function () { return new RE("(?#abc", "X").matches("a"); });
t(function () { return new RE("[a-z]", "Xi").matches("A"); });
var RE = Java.type("org.apache.xerces.utils.regex.RegularExpression");
var S = Java.type("java.lang.String");
var re = new RE("[a-z]+", "X");
var m = re.getClass().getMethod("matches", S.class);
try { print(m.invoke(re, [null])); } catch (e) { var c = e.getCause ? e.getCause() : e; print("THROW " + c.getClass().getName() + ": " + c.getMessage()); }
