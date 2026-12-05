/*
 * What new URL("file:...<folder>/").openStream() hands back for a folder: Java 8's
 * sun.net.www.protocol.file.FileURLConnection lists the folder (File.list() sorted with
 * Collator.getInstance(), each name followed by "\n", in the default charset).
 *
 * Run it on a folder holding exactly the four XSDs, with the oracle's locale and charset:
 *   jjs -J-Duser.language=en -J-Duser.country=US -J-Dfile.encoding=Cp1252 probe-dirlist.js -- <folder>
 * Recorded 2026-12-01 on JRE 1.8.0_491 (the four names; the files held one line each):
 *   en_US
 *   "adlcp_rootv1p2.xsd\nims_xml.xsd\nimscp_rootv1p1p2.xsd\nimsmd_rootv1p2p1.xsd\n"
 * Used by: src/cp/xerces/JavaURL.ts USER_DIR_LISTING.
 */
var folder = new java.io.File(arguments[0]);
var stream = folder.toURI().toURL().openConnection().getInputStream();
var bytes = new java.io.ByteArrayOutputStream();
var b;
while ((b = stream.read()) >= 0) bytes.write(b);
print(java.util.Locale.getDefault());
print(JSON.stringify(String(new java.lang.String(bytes.toByteArray(), "ISO-8859-1"))));
