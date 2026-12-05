// jjs probe: org.apache.xerces.utils.regex.RegularExpression(pattern, "X").matches(s) in the original jar.
// Prints one line per case: JSON [pattern, options, target, result] where result is true/false or
// "THROW <class>: <message>" (construction or matching).
var RE = Java.type("org.apache.xerces.utils.regex.RegularExpression");
var Locale = Java.type("java.util.Locale");
print("LOCALE " + Locale.getDefault());

var LANG = "([a-zA-Z]{2}|[iI]-[a-zA-Z]+|[xX]-[a-zA-Z]+)(-[a-zA-Z]+)*";
var langTargets = ["en", "EN", "en-US", "en-us-x", "i-navajo", "I-x", "x-klingon", "X-abcdefgh", "x-abcdefghi",
  "e", "eng", "en-", "-en", "en--us", "not a language", "", " en", "en ", "de-CH-1901", "zh-Hant-TW", "a1",
  "en_US", "ü", "x-", "i-", "en-US-", "ab-c-d-e-f", "EN-gb", "ix-a", "xx-yy-zz"];

var cases = [];
for (var i = 0; i < langTargets.length; i++) cases.push([LANG, "X", langTargets[i]]);

var others = {
  "[0-9]{1,3}": ["", "1", "12", "123", "1234", "12345", "a", "12a"],
  "[0-9]{2}": ["1", "12", "123"],
  "[0-9]{2,}": ["1", "12", "123", "1234"],
  "(a|b)+c": ["c", "ac", "abc", "babac", "abcc", "ab", "abd"],
  "[^abc]*": ["", "xyz", "xaz", "dd", "c"],
  "[a-z]+": ["", "abc", "aBc", "z"],
  "[a-z-]+": ["a-b", "-", "A"],
  "[a-cx-z]*q": ["q", "abq", "xyzq", "dq"],
  "x(y|z)*": ["x", "xy", "xyzzy", "xa"],
  "[a-z]{2}(-[a-z]{2})?": ["ab", "ab-cd", "ab-"],
  "a.c": ["abc"],
  "ab": ["ab"],
  "a": ["a"],
  "\\d+": ["12"],
  "a|": ["a"],
  "": [""],
  "(?:a)": ["a"],
  "[a-z": ["a"],
  "a{2": ["aa"],
  "a{x}": ["a"],
  "[z-a]": ["a"],
  "[a]]": ["a"],
  "[[]": ["["],
  "(a": ["a"],
  "a)": ["a"],
  "*a": ["a"],
  "(?": ["a"],
  "a\\": ["a"],
  "[ab]{1,2}": ["a", "ab", "abab", "ababab"],
  "(ab|cd)": ["ab"],
  "(a|bc)(d|e)": ["ad", "bce", "be", "a"]
};
for (var p in others) {
  var ts = others[p];
  for (var j = 0; j < ts.length; j++) cases.push([p, "X", ts[j]]);
}
cases.push(["[0-9]+", "Xq", "1"]);
cases.push(["[0-9]+", null, "1"]);

for (var k = 0; k < cases.length; k++) {
  var c = cases[k];
  var result;
  try {
    var re = new RE(c[0], c[1]);
    try {
      result = re.matches(c[2]);
    } catch (e) {
      result = "THROW-MATCH " + e.getClass().getName() + ": " + e.getMessage();
    }
  } catch (e) {
    result = "THROW " + e.getClass().getName() + ": " + e.getMessage();
  }
  print(JSON.stringify([c[0], c[1], c[2], result]));
}
