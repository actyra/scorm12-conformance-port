// Shared case table for the grammar probe (jjs) and test/cp-xerces-grammar.test.ts (agent-grammar, 2026-11-30).
// Content spec nodes:
//   ["leaf", name, uri?]  ["empty"] (leaf -1, EMPTY_STRING)  ["any", type?]  ["anyns", uri]  ["anyother", uri]
//   ["seq", l, r]  ["choice", l, r]  ["opt", c]  ["star", c]  ["plus", c]  ["occ", c, min, max]  (max -2 = unbounded)
// Children: space separated tokens; "name" (uri ""), "name@uri", "#" (character data: localpart -1).
var SYMBOLS = ["a", "b", "c", "d", "x", "urn:x", "urn:y", "att1", "att2", "dflt"];
var MODELS = [
  { id: "M1 leaf", type: 4, spec: ["leaf", "a"], kids: ["", "a", "a a", "b", "a@urn:x"] },
  { id: "M2 a?", type: 4, spec: ["opt", ["leaf", "a"]], kids: ["", "a", "a a", "b"] },
  { id: "M3 a|b", type: 4, spec: ["choice", ["leaf", "a"], ["leaf", "b"]], kids: ["", "a", "b", "a b", "c"] },
  { id: "M4 a,b", type: 4, spec: ["seq", ["leaf", "a"], ["leaf", "b"]], kids: ["", "a", "a b", "b a", "a b c"] },
  { id: "M5 a+", type: 4, spec: ["plus", ["leaf", "a"]], kids: ["", "a", "a a a", "a b"] },
  { id: "M6 nested", type: 4,
    spec: ["seq", ["leaf", "a"], ["seq", ["star", ["choice", ["leaf", "b"], ["leaf", "c"]]], ["opt", ["leaf", "d"]]]],
    kids: ["", "a", "a d", "a b c b", "a b c d", "a d d", "b", "a c x"] },
  { id: "M7 same-type seq", type: 4,
    spec: ["seq", ["seq", ["leaf", "a"], ["leaf", "b"]], ["seq", ["leaf", "c"], ["leaf", "d"]]],
    kids: ["a b c d", "a b c", "a b d c", "", "a b c d a", "a@urn:x b c d"] },
  { id: "M8 occ{2,4}", type: 4, spec: ["seq", ["occ", ["leaf", "a"], 2, 4], ["leaf", "b"]],
    kids: ["a b", "a a b", "a a a b", "a a a a b", "a a a a a b", "a a"] },
  { id: "M9 occ{0,3},{3,unb}", type: 4, spec: ["seq", ["occ", ["leaf", "a"], 0, 3], ["occ", ["leaf", "b"], 3, -2]],
    kids: ["b b b", "a b b b", "a a a b b b b b", "a a a a b b b", "b b", "a b b b a"] },
  { id: "M10 any", type: 4, spec: ["seq", ["leaf", "a"], ["star", ["any"]]],
    kids: ["a", "a x", "a x@urn:x b@urn:y", "x", "a a a", ""] },
  { id: "M11 anyns/anyother", type: 4,
    spec: ["seq", ["anyns", "urn:x"], ["choice", ["anyother", "urn:x"], ["leaf", "c"]]],
    kids: ["x@urn:x c", "a@urn:x b@urn:y", "a@urn:x b@urn:x", "a c", "a@urn:x b", "c@urn:x"] },
  { id: "M12 lax any +", type: 4, spec: ["plus", ["seq", ["any", 22], ["leaf", "b"]]],
    kids: ["x b", "x b a b", "b", "x b x", ""] },
  { id: "M13 mixed a,b", type: 3, spec: ["seq", ["leaf", "a"], ["leaf", "b"]],
    kids: ["a b", "# a # b #", "#", "a # # c", ""] },
  { id: "M14 mixed empty", type: 3, spec: ["empty"], kids: ["", "#", "# #", "a"] },
  { id: "M15 (a,b)+ choice", type: 4, spec: ["plus", ["choice", ["seq", ["leaf", "a"], ["leaf", "b"]], ["seq", ["leaf", "a"], ["leaf", "c"]]]],
    kids: ["a b", "a c", "a b a c", "a", "a d"] }
];
// toString-only rows (built on a second grammar). Extra node forms: ["leafn", name] (leaf with uri -1),
// ["pcdata"] (leaf -1/-1), ["all", l, r], and an optional type on any/anyns/anyother.
var STRINGS = [
  ["star", ["leaf", "a"]], ["star", ["leafn", "a"]], ["plus", ["leafn", "a"]], ["opt", ["leafn", "a"]],
  ["pcdata"], ["star", ["pcdata"]], ["plus", ["pcdata"]], ["star", ["any"]],
  ["any"], ["any", 38], ["anyother", "urn:x"], ["anyns", "urn:x"], ["anyns", "urn:y", 40],
  ["star", ["opt", ["leaf", "a"]]], ["opt", ["star", ["leaf", "a"]]], ["plus", ["plus", ["leaf", "a"]]],
  ["opt", ["any"]], ["opt", ["seq", ["leaf", "a"], ["leaf", "b"]]],
  ["all", ["leaf", "a"], ["leaf", "b"]], ["all", ["all", ["leaf", "a"], ["leaf", "b"]], ["opt", ["leaf", "c"]]],
  ["choice", ["leaf", "a"], ["choice", ["leaf", "b"], ["leaf", "c"]]],
  ["choice", ["choice", ["leaf", "a"], ["leaf", "b"]], ["leaf", "c"]],
  ["seq", ["star", ["leafn", "a"]], ["plus", ["pcdata"]]],
  ["seq", ["opt", ["choice", ["leaf", "a"], ["leaf", "b"]]], ["star", ["seq", ["leaf", "c"], ["any"]]]],
  ["choice", ["anyother", "urn:x"], ["anyns", "urn:y"]],
  ["seq", ["leaf", "a"], ["choice", ["pcdata"], ["star", ["plus", ["leaf", "b"]]]]]
];
