/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/XMLDeclRecognizer.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The base class of the encoding recognizers and its prescan of an XMLDecl / TextDecl for the encoding
 * name. registerDefaultRecognizers is translated in DefaultReaderFactory.ts
 * (XMLDeclRecognizer_registerDefaultRecognizers): it constructs the three subclasses, and a module that
 * both defines this base class and imports its subclasses would be an import cycle that fails at load
 * time (a subclass's "extends" would run before this class exists).
 */
import type { XMLEntityReaderFactory } from "./DefaultReaderFactory.ts";
import type { ChunkyByteArray } from "./ChunkyByteArray.ts";
import type { StringPool } from "./StringPool.ts";
import type { EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";

const C = (s: string) => s.charCodeAt(0);

// [23] XMLDecl ::= '<?xml' VersionInfo EncodingDecl? SDDecl? S? '?>'
// [77] TextDecl ::= '<?xml' VersionInfo? EncodingDecl S? '?>'
const xml_string = "xml";
// [24] VersionInfo ::= S 'version' Eq (' VersionNum ' | " VersionNum ")
const version_string = "version";
// [80] EncodingDecl ::= S 'encoding' Eq ('"' EncName '"' |  "'" EncName "'" )
const encoding_string = "encoding";

export abstract class XMLDeclRecognizer {
  abstract recognize(
    readerFactory: XMLEntityReaderFactory,
    entityHandler: ReaderOwner,
    errorReporter: XMLErrorReporter,
    sendCharDataAsCharArray: boolean,
    stringPool: StringPool,
    data: ChunkyByteArray,
    xmlDecl: boolean,
    allowJavaEncodingName: boolean,
  ): EntityReader | null;

  /**
   * From the standard:
   * [23] XMLDecl ::= '<?xml' VersionInfo EncodingDecl? SDDecl? S? '?>'
   * [24] VersionInfo ::= S 'version' Eq (' VersionNum ' | " VersionNum ")
   * [80] EncodingDecl ::= S 'encoding' Eq ('"' EncName '"' |  "'" EncName "'" )
   * [81] EncName ::= [A-Za-z] ([A-Za-z0-9._] | '-')*
   * [77] TextDecl ::= '<?xml' VersionInfo? EncodingDecl S? '?>'
   */
  protected prescanXMLDeclOrTextDecl(entityReader: EntityReader, xmlDecl: boolean): number {
    if (!entityReader.lookingAtChar(C("<"), true)) return -1;
    if (!entityReader.lookingAtChar(C("?"), true)) return -1;
    if (!entityReader.skippedString(xml_string)) return -1;
    entityReader.skipPastSpaces();
    if (entityReader.skippedString(version_string)) {
      entityReader.skipPastSpaces();
      if (!entityReader.lookingAtChar(C("="), true)) return -1;
      entityReader.skipPastSpaces();
      const versionIndex = entityReader.scanStringLiteral();
      if (versionIndex < 0) return -1;
      if (!entityReader.lookingAtSpace(true)) return -1;
      entityReader.skipPastSpaces();
    } else if (xmlDecl) {
      return -1;
    }
    if (!entityReader.skippedString(encoding_string)) return -1;
    entityReader.skipPastSpaces();
    if (!entityReader.lookingAtChar(C("="), true)) return -1;
    entityReader.skipPastSpaces();
    const encodingIndex = entityReader.scanStringLiteral();
    return encodingIndex;
  }
}
