/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/readers/DefaultEntityHandler.java with
 * its inner NullReader and EntityPool), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Reader creation goes through DefaultReaderFactory.ts: a character stream (ADL's FileReader) gets a
 * CharReader; a byte stream (ADL's second parse, a ByteArrayInputStream) or a system id opened with
 * JavaURL.openURLStream (the schema documents) goes through the XML declaration recognizers to a
 * UTF8Reader or a character reader for the declared encoding.
 *
 * expandSystemId: translated in full over org.apache.xerces.utils.URI (URI.ts) and fixURI, with
 * user.dir taken as JavaURL.USER_DIR. During a main parse the document's systemId is null, so
 * fSystemId is "" and a relative schema location is returned unexpanded (new URI("") throws); the
 * schema parser, whose base is null, then expands it against user.dir.
 *
 * reset(StringPool) and EntityPool.reset(StringPool): XMLParser.resetOrCopy, for ADL's second parse on
 * the same parser.
 */
import { nn } from "./AbstractCharReader.ts";
import type { CharBuffer, QName } from "./CharDataChunk.ts";
import { DefaultReaderFactory } from "./DefaultReaderFactory.ts";
import { JavaThrowable, XercesNotModeled, throwJava } from "./java.ts";
import { IO0, XERCES_IMPLEMENTATION_DOMAIN, XML_DOMAIN } from "./messages.ts";
import { StringReader } from "./StringReader.ts";
import { validEncName } from "./XMLCharacterProperties.ts";
import { URI } from "./URI.ts";
import { USER_DIR } from "./JavaURL.ts";
import type { StringPool } from "./StringPool.ts";
import * as EH from "./XMLEntityHandler.ts";
import type { CharArrayRange, CharDataHandler, EntityReader, ReaderOwner, XMLErrorReporter } from "./XMLEntityHandler.ts";
import * as XM from "./XMLMessagesData.ts";

/** org.xml.sax.InputSource, the fields ADL's parse uses */
export interface InputSource {
  characterStream: string | null;
  /** getByteStream(): the stream's bytes (read through a ByteArrayInputStream) */
  byteStream?: Uint8Array | null;
  /** getEncoding(): with a byte stream, the Java charset name for an InputStreamReader */
  encoding?: string | null;
  systemId: string | null;
  publicId: string | null;
}

/**
 * org.xml.sax.EntityResolver. resolveEntity may throw a JavaThrowable SAXException or IOException; a
 * null result means "use the default" (DefaultEntityHandler opens the system identifier itself).
 */
export interface EntityResolver {
  resolveEntity(publicId: string | null, systemId: string | null): InputSource | null;
}

export interface EventHandler {
  startEntityReference(entityName: number, entityType: number, entityContext: number): void;
  endEntityReference(entityName: number, entityType: number, entityContext: number): void;
  sendEndOfInputNotifications(entityName: number, moreToFollow: boolean): void;
  sendReaderChangeNotifications(reader: EntityReader | null, readerId: number): void;
  externalEntityStandaloneCheck(): boolean;
  getValidating(): boolean;
}

class ReaderState {
  reader: EntityReader | null = null;
  source: InputSource | null = null;
  entityName = -1;
  entityType = -1;
  entityContext = -1;
  publicId: string | null = null;
  systemId: string | null = null;
  readerId = -1;
  depth = -1;
}

/**
 * DefaultEntityHandler.fixURI: the platform separator becomes '/', and a Windows drive letter gets a
 * leading '/'. File.separatorChar is '\\' (the original ran on Windows).
 */
function fixURI(str: string): string {
  str = str.split("\\").join("/");
  if (str.length >= 2) {
    const ch1 = str.charCodeAt(1);
    if (ch1 === 0x3a) {
      // Character.toUpperCase(char): a one-char result only (String.toUpperCase can expand, e.g. U+00DF)
      const up = str.charAt(0).toUpperCase();
      const ch0 = up.length === 1 ? up.charCodeAt(0) : str.charCodeAt(0);
      if (ch0 >= 0x41 && ch0 <= 0x5a) {
        str = "/" + str;
      }
    }
  }
  return str;
}

class NullReader implements EntityReader {
  currentOffset(): number { return -1; }
  getLineNumber(): number { return -1; }
  getColumnNumber(): number { return -1; }
  setInCDSect(_inCDSect: boolean): void {}
  getInCDSect(): boolean { return false; }
  append(_charBuffer: CharBuffer, _offset: number, _length: number): void {}
  addString(_offset: number, _length: number): number { return -1; }
  addSymbol(_offset: number, _length: number): number { return -1; }
  lookingAtChar(_ch: number, _skipPastChar: boolean): boolean { return false; }
  lookingAtValidChar(_skipPastChar: boolean): boolean { return false; }
  lookingAtSpace(_skipPastChar: boolean): boolean { return false; }
  skipToChar(_ch: number): void {}
  skipPastSpaces(): void {}
  skipPastName(_fastcheck: number): void {}
  skipPastNmtoken(_fastcheck: number): void {}
  skippedString(_s: string): boolean { return false; }
  scanInvalidChar(): number { return -1; }
  scanCharRef(_hex: boolean): number { return EH.CHARREF_RESULT_INVALID_CHAR; }
  scanStringLiteral(): number { return EH.STRINGLIT_RESULT_QUOTE_REQUIRED; }
  scanAttValue(_qchar: number, _asSymbol: boolean): number { return EH.ATTVALUE_RESULT_INVALID_CHAR; }
  scanEntityValue(_qchar: number, _createString: boolean): number { return EH.ENTITYVALUE_RESULT_INVALID_CHAR; }
  scanExpectedName(_fastcheck: number, _expectedName: CharArrayRange): boolean { return false; }
  scanQName(_fastcheck: number, qname: QName): void { qname.clear(); }
  scanName(_fastcheck: number): number { return -1; }
  scanContent(_element: QName): number { return EH.CONTENT_RESULT_INVALID_CHAR; }
}

export function isNullReader(r: EntityReader | null): boolean {
  return r instanceof NullReader;
}

export class EntityPool {
  private fStringPool: StringPool;
  private fEntityCount = 0;
  private fName: number[] = [];
  private fValue: number[] = [];
  private fPublicId: number[] = [];
  private fSystemId: number[] = [];
  private fBaseSystemId: number[] = [];
  private fNotationName: number[] = [];
  private fDeclIsExternal: boolean[] = [];
  private fNotationListHead = -1;

  private readonly fCreateStandardEntities: boolean;

  /**
   * EntityPool.reset(StringPool), called by DefaultEntityHandler.reset when a parser is reused. The arrays
   * are not cleared in the Java either: fEntityCount = 0 makes the old slots unreachable, and they are
   * overwritten as declarations are added again. fRequiredNotations is not kept here (notations are not
   * translated), so its removeAllElements has nothing to clear.
   */
  reset(stringPool: StringPool): void {
    this.fStringPool = stringPool;
    this.fEntityCount = 0;
    this.fNotationListHead = -1;
    if (this.fCreateStandardEntities) {
      this.createInternalEntity("lt", "&#60;");
      this.createInternalEntity("gt", ">");
      this.createInternalEntity("amp", "&#38;");
      this.createInternalEntity("apos", "'");
      this.createInternalEntity("quot", '"');
    }
  }

  constructor(stringPool: StringPool, createStandardEntities: boolean) {
    this.fStringPool = stringPool;
    this.fCreateStandardEntities = createStandardEntities;
    if (createStandardEntities) {
      this.createInternalEntity("lt", "&#60;");
      this.createInternalEntity("gt", ">");
      this.createInternalEntity("amp", "&#38;");
      this.createInternalEntity("apos", "'");
      this.createInternalEntity("quot", '"');
    }
  }

  private createInternalEntity(name: string, value: string): void {
    const i = this.fEntityCount;
    this.fName[i] = this.fStringPool.addSymbol(name);
    this.fValue[i] = this.fStringPool.addString(value);
    this.fPublicId[i] = -1;
    this.fSystemId[i] = -1;
    this.fBaseSystemId[i] = -1;
    this.fNotationName[i] = -1;
    this.fDeclIsExternal[i] = false;
    this.fEntityCount++;
  }

  addEntityDecl(name: number, value: number, publicId: number, systemId: number, baseSystemId: number, notationName: number, isExternal: boolean): number {
    const i = this.fEntityCount;
    this.fName[i] = name;
    this.fValue[i] = value;
    this.fPublicId[i] = publicId;
    this.fSystemId[i] = systemId;
    this.fBaseSystemId[i] = baseSystemId;
    this.fNotationName[i] = notationName;
    this.fDeclIsExternal[i] = isExternal;
    return this.fEntityCount++;
  }

  /** the first declaration of a name binds: lookup scans from index 0 */
  lookupEntity(nameIndex: number): number {
    if (nameIndex === -1) return -1;
    for (let entityIndex = 0; entityIndex < this.fEntityCount; entityIndex++) {
      if (this.fName[entityIndex] === nameIndex) return entityIndex;
    }
    return -1;
  }

  isExternalEntity(entityIndex: number): boolean {
    return this.fValue[entityIndex] === -1;
  }

  isUnparsedEntity(entityIndex: number): boolean {
    return this.fNotationName[entityIndex] !== -1;
  }

  getEntityDeclIsExternal(entityIndex: number): boolean {
    return this.fDeclIsExternal[entityIndex]!;
  }

  getEntityValue(entityIndex: number): number {
    return this.fValue[entityIndex]!;
  }

  getPublicId(entityIndex: number): number {
    return this.fPublicId[entityIndex]!;
  }

  getSystemId(entityIndex: number): number {
    return this.fSystemId[entityIndex]!;
  }

  getBaseSystemId(entityIndex: number): string | null {
    const baseIndex = this.fBaseSystemId[entityIndex]!;
    return baseIndex === -1 ? null : this.fStringPool.toString(baseIndex);
  }

  isNotationDeclared(nameIndex: number): boolean {
    let nIndex = this.fNotationListHead;
    while (nIndex !== -1) {
      if (this.fNotationName[nIndex] === nameIndex) return true;
      nIndex = this.fValue[nIndex]!;
    }
    return false;
  }
}

export class DefaultEntityHandler implements ReaderOwner {
  private fStringPool: StringPool;
  private fEventHandler: EventHandler | null = null;
  private fCharDataHandler: CharDataHandler | null = null;
  private fErrorReporter: XMLErrorReporter;
  private fEntityPool: EntityPool;
  private fParameterEntityPool: EntityPool | null = null;
  private fEntityTypeStack: number[] = [];
  private fEntityNameStack: number[] = [];
  private fEntityStackDepth = 0;
  private fReaderStack: ReaderState[] = [];
  private fReader: EntityReader | null = null;
  private fSource: InputSource | null = null;
  private fEntityName = -1;
  private fEntityType = -1;
  private fEntityContext = -1;
  private fPublicId: string | null = null;
  private fSystemId: string | null = null;
  private fReaderId = -1;
  private fReaderDepth = -1;
  private fNextReaderId = 0;
  private fNullReader: NullReader | null = null;
  private fSendCharDataAsCharArray = false;

  constructor(stringPool: StringPool, errorReporter: XMLErrorReporter) {
    this.fStringPool = stringPool;
    this.fErrorReporter = errorReporter;
    this.fEntityPool = new EntityPool(this.fStringPool, true);
  }

  /** reset(StringPool): XMLParser.resetOrCopy calls it before a reused parser's next parse */
  reset(stringPool: StringPool): void {
    this.fStringPool = stringPool;
    this.fEntityPool.reset(this.fStringPool);
    this.fParameterEntityPool = null;
    this.fReaderStack.length = 0;
    this.fEntityStackDepth = 0;
    this.fReader = null;
    this.fSource = null;
    this.fEntityName = -1;
    this.fEntityType = -1;
    this.fEntityContext = -1;
    this.fPublicId = null;
    this.fSystemId = null;
    this.fReaderId = -1;
    this.fReaderDepth = -1;
    this.fNextReaderId = 0;
  }

  private fResolver: EntityResolver | null = null;

  /**
   * setEntityResolver/getEntityResolver. The resolver is consulted only for external entities and the
   * external DTD subset (startReadingFromEntity / startReadingFromExternalSubset in the Java), never for
   * the document itself; those paths are translated only as far as stage 2 reached them.
   */
  setEntityResolver(resolver: EntityResolver | null): void {
    this.fResolver = resolver;
  }
  getEntityResolver(): EntityResolver | null {
    return this.fResolver;
  }

  setEventHandler(eventHandler: EventHandler): void {
    this.fEventHandler = eventHandler;
  }

  setCharDataHandler(charDataHandler: CharDataHandler): void {
    this.fCharDataHandler = charDataHandler;
  }

  getCharDataHandler(): CharDataHandler | null {
    return this.fCharDataHandler;
  }

  setSendCharDataAsCharArray(flag: boolean): void {
    this.fSendCharDataAsCharArray = flag;
  }

  private events(): EventHandler {
    return nn(this.fEventHandler, "DefaultEntityHandler.fEventHandler");
  }

  addInternalPEDecl(name: number, value: number, isExternal: boolean): number {
    if (this.fParameterEntityPool === null) this.fParameterEntityPool = new EntityPool(this.fStringPool, false);
    return this.fParameterEntityPool.addEntityDecl(name, value, -1, -1, -1, -1, isExternal);
  }

  addExternalPEDecl(name: number, publicId: number, systemId: number, isExternal: boolean): number {
    if (this.fParameterEntityPool === null) this.fParameterEntityPool = new EntityPool(this.fStringPool, false);
    return this.fParameterEntityPool.addEntityDecl(name, -1, publicId, systemId, this.fStringPool.addSymbol(nn(this.fSystemId)), -1, isExternal);
  }

  addInternalEntityDecl(name: number, value: number, isExternal: boolean): number {
    return this.fEntityPool.addEntityDecl(name, value, -1, -1, -1, -1, isExternal);
  }

  addExternalEntityDecl(name: number, publicId: number, systemId: number, isExternal: boolean): number {
    return this.fEntityPool.addEntityDecl(name, -1, publicId, systemId, this.fStringPool.addSymbol(nn(this.fSystemId)), -1, isExternal);
  }

  addUnparsedEntityDecl(_name: number, _publicId: number, _systemId: number, _notationName: number, _isExternal: boolean): number {
    throw new XercesNotModeled("DefaultEntityHandler.addUnparsedEntityDecl (an unparsed entity declaration)");
  }

  isUnparsedEntity(entityName: number): boolean {
    const entityHandle = this.fEntityPool.lookupEntity(entityName);
    return entityHandle !== -1 && this.fEntityPool.isUnparsedEntity(entityHandle);
  }

  protected lookupEntity(entityNameIndex: number): number {
    return this.fEntityPool.lookupEntity(entityNameIndex);
  }

  private reportRecoverableXMLError(majorCode: number, minorCode: number, stringIndex1: number): void {
    const args = [this.fStringPool.toString(stringIndex1)];
    this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, minorCode, args, EH.ERRORTYPE_RECOVERABLE_ERROR);
  }

  externalReferenceInContent(entityHandle: number): boolean {
    const external = this.fEntityPool.isExternalEntity(entityHandle);
    if (this.events().externalEntityStandaloneCheck()) {
      if (external) {
        this.reportRecoverableXMLError(XM.MSG_EXTERNAL_ENTITY_NOT_PERMITTED, XM.VC_STANDALONE_DOCUMENT_DECLARATION, this.fEntityName);
      } else if (this.fEntityPool.getEntityDeclIsExternal(entityHandle)) {
        this.reportRecoverableXMLError(XM.MSG_REFERENCE_TO_EXTERNALLY_DECLARED_ENTITY_WHEN_STANDALONE, XM.VC_STANDALONE_DOCUMENT_DECLARATION, this.fEntityName);
      }
    }
    return external;
  }

  protected valueOfReferenceInAttValue(entityHandle: number): number {
    if (this.events().externalEntityStandaloneCheck() && this.fEntityPool.getEntityDeclIsExternal(entityHandle)) {
      this.reportRecoverableXMLError(XM.MSG_REFERENCE_TO_EXTERNALLY_DECLARED_ENTITY_WHEN_STANDALONE, XM.VC_STANDALONE_DOCUMENT_DECLARATION, this.fEntityName);
    }
    return this.fEntityPool.getEntityValue(entityHandle);
  }

  protected isExternalEntity(entityHandle: number): boolean {
    return this.fEntityPool.isExternalEntity(entityHandle);
  }

  protected getEntityValue(entityHandle: number): number {
    return this.fEntityPool.getEntityValue(entityHandle);
  }

  protected getPublicIdOfEntity(entityHandle: number): string | null {
    return this.fStringPool.toString(this.fEntityPool.getPublicId(entityHandle));
  }

  protected getSystemIdOfEntity(entityHandle: number): string | null {
    return this.fStringPool.toString(this.fEntityPool.getSystemId(entityHandle));
  }

  protected lookupParameterEntity(peName: number): number {
    let entityHandle = -1;
    if (this.fParameterEntityPool !== null) entityHandle = this.fParameterEntityPool.lookupEntity(peName);
    return entityHandle;
  }

  getEntityReader(): EntityReader | null {
    return this.fReader;
  }

  expandSystemId(systemId: string | null): string | null {
    return this.expandSystemIdWithBase(systemId, this.fSystemId);
  }

  private expandSystemIdWithBase(systemId: string | null, currentSystemId: string | null): string | null {
    let id = systemId;
    if (id === null || id.length === 0) {
      return "";
    }
    try {
      URI.create_S(id);
      return systemId;
    } catch (e) {
      if (!(e instanceof JavaThrowable && e.isA("MalformedURIException"))) throw e;
      // continue on...
    }
    id = fixURI(id);
    let base: URI | null = null;
    let uri: URI | null = null;
    try {
      if (currentSystemId === null) {
        // System.getProperty("user.dir"): the folder the original ran in
        let dir = fixURI(USER_DIR);
        if (!dir.endsWith("/")) {
          dir = dir + "/";
        }
        base = URI.create_SSSSS("file", "", dir, null, null);
      } else {
        base = URI.create_S(currentSystemId);
      }
      uri = URI.create_OS(base, id);
    } catch (e) {
      // catch (Exception e): let it go through
      if (!(e instanceof JavaThrowable && e.isA("Exception"))) throw e;
    }
    if (uri === null) {
      return systemId;
    }
    return uri.toString();
  }

  /** DefaultReaderFactory.createReader for ADL's sources */
  private createReader(source: InputSource, systemId: string | null): EntityReader {
    // fReaderFactory.createReader(this, fErrorReporter, source, fSystemId, xmlDecl, fStringPool). The Java
    // passes xmlDecl = true from startReadingFromDocument and false (textDecl) from
    // startReadingFromExternalEntity; those are exactly the callers where fEntityType is DOCUMENT and where
    // it is not. A new factory per call is the same as the Java's one fReaderFactory: its only state is
    // the sendCharDataAsCharArray flag (set here) and the default recognizers, which keep no state between
    // calls. A character stream still gets the same CharReader as before (createCharReader).
    const xmlDecl = this.fEntityType === EH.ENTITYTYPE_DOCUMENT;
    const readerFactory = new DefaultReaderFactory();
    readerFactory.setSendCharDataAsCharArray(this.fSendCharDataAsCharArray);
    return readerFactory.createReader(this, this.fErrorReporter, source, systemId, xmlDecl, this.fStringPool);
  }

  startReadingFromDocument(source: InputSource): boolean {
    this.pushEntity(false, -2);
    this.fSystemId = null;
    this.pushNullReader();
    this.fEntityName = -2;
    this.fEntityType = EH.ENTITYTYPE_DOCUMENT;
    this.fEntityContext = EH.ENTITYREF_DOCUMENT;
    this.fReaderDepth = 0;
    this.fReaderId = this.fNextReaderId++;
    this.fPublicId = source.publicId;
    this.fSystemId = source.systemId;
    this.events().startEntityReference(this.fEntityName, this.fEntityType, this.fEntityContext);
    this.fSystemId = this.expandSystemIdWithBase(this.fSystemId, null);
    this.fSource = source;
    try {
      this.fReader = this.createReader(source, this.fSystemId);
    } catch (e) {
      if (e instanceof JavaThrowable && e.isA("MalformedURLException")) {
        const errorSystemId = this.fSystemId;
        this.events().endEntityReference(this.fEntityName, this.fEntityType, this.fEntityContext);
        this.popReader();
        this.popEntity();
        this.fReader = null;
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XERCES_IMPLEMENTATION_DOMAIN, IO0, 0, [errorSystemId], EH.ERRORTYPE_FATAL_ERROR);
      } else if (e instanceof JavaThrowable && e.isA("FileNotFoundException")) {
        const errorSystemId = this.fSystemId;
        this.events().endEntityReference(this.fEntityName, this.fEntityType, this.fEntityContext);
        this.popReader();
        this.popEntity();
        this.fReader = null;
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XERCES_IMPLEMENTATION_DOMAIN, IO0, 0, [errorSystemId], EH.ERRORTYPE_RECOVERABLE_ERROR);
        throw e;
      } else if (e instanceof JavaThrowable && e.isA("UnsupportedEncodingException")) {
        this.events().endEntityReference(this.fEntityName, this.fEntityType, this.fEntityContext);
        this.popReader();
        this.popEntity();
        this.fReader = null;
        const encoding = e.javaMessage;
        if (encoding === null) {
          this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_ENCODING_REQUIRED, XM.P81_REQUIRED, null, EH.ERRORTYPE_FATAL_ERROR);
        } else if (!validEncName(encoding)) {
          this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_ENCODINGDECL_INVALID, XM.P81_INVALID_VALUE, [encoding], EH.ERRORTYPE_FATAL_ERROR);
        } else {
          this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_ENCODING_NOT_SUPPORTED, XM.P81_NOT_SUPPORTED, [encoding], EH.ERRORTYPE_FATAL_ERROR);
        }
      } else throw e;
    }
    this.events().sendReaderChangeNotifications(this.fReader, this.fReaderId);
    return this.fReader !== null;
  }

  startReadingFromExternalSubset(publicId: string | null, systemId: string | null, readerDepth: number): void {
    this.pushEntity(true, -1);
    this.pushReader();
    this.pushNullReader();
    this.fEntityName = -1;
    this.fEntityType = EH.ENTITYTYPE_EXTERNAL_SUBSET;
    this.fEntityContext = EH.ENTITYREF_EXTERNAL_SUBSET;
    this.fReaderDepth = readerDepth;
    this.fReaderId = this.fNextReaderId++;
    this.fPublicId = publicId;
    this.fSystemId = systemId;
    this.startReadingFromExternalEntity(false, -1);
  }

  stopReadingFromExternalSubset(): void {
    if (!(this.fReader instanceof NullReader)) throwJava("RuntimeException", "FWK004 cannot happen 18\n18");
    this.popReader();
    this.events().sendReaderChangeNotifications(this.fReader, this.fReaderId);
  }

  startReadingFromEntity(entityName: number, readerDepth: number, context: number): boolean {
    if (context > EH.ENTITYREF_IN_CONTENT) return this.startReadingFromParameterEntity(entityName, readerDepth, context);
    const entityHandle = this.lookupEntity(entityName);
    if (entityHandle < 0) {
      let minorCode = XM.VC_ENTITY_DECLARED;
      let errorType = EH.ERRORTYPE_RECOVERABLE_ERROR;
      if (this.fEntityContext === EH.ENTITYREF_DOCUMENT || this.fEntityContext === EH.ENTITYREF_IN_ATTVALUE) {
        minorCode = XM.WFC_ENTITY_DECLARED;
        errorType = EH.ERRORTYPE_FATAL_ERROR;
      } else if (!this.events().getValidating()) {
        return false;
      }
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_ENTITY_NOT_DECLARED, minorCode, [this.fStringPool.toString(entityName)], errorType);
      return false;
    }
    if (context === EH.ENTITYREF_IN_CONTENT) {
      if (this.fEntityPool.isUnparsedEntity(entityHandle)) {
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_REFERENCE_TO_UNPARSED_ENTITY, XM.WFC_PARSED_ENTITY, [this.fStringPool.toString(entityName)], EH.ERRORTYPE_FATAL_ERROR);
        return false;
      }
    } else {
      if (this.isExternalEntity(entityHandle)) {
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_REFERENCE_TO_EXTERNAL_ENTITY, XM.WFC_NO_EXTERNAL_ENTITY_REFERENCES, [this.fStringPool.toString(entityName)], EH.ERRORTYPE_FATAL_ERROR);
        return false;
      }
    }
    if (!this.pushEntity(false, entityName)) {
      const args = [this.fStringPool.toString(entityName), this.entityReferencePath(false, entityName)];
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, XM.MSG_RECURSIVE_REFERENCE, XM.WFC_NO_RECURSION, args, EH.ERRORTYPE_FATAL_ERROR);
      return false;
    }
    this.pushReader();
    this.fEntityName = entityName;
    this.fEntityContext = context;
    this.fReaderDepth = readerDepth;
    this.fReaderId = this.fNextReaderId++;
    if (context !== EH.ENTITYREF_IN_CONTENT || !this.externalReferenceInContent(entityHandle)) {
      this.fEntityType = EH.ENTITYTYPE_INTERNAL;
      this.fPublicId = null;
      let value = -1;
      if (context === EH.ENTITYREF_IN_CONTENT || context === EH.ENTITYREF_IN_DEFAULTATTVALUE) value = this.getEntityValue(entityHandle);
      else value = this.valueOfReferenceInAttValue(entityHandle);
      this.startReadingFromInternalEntity(value, false);
      return false;
    }
    this.fEntityType = EH.ENTITYTYPE_EXTERNAL;
    this.fPublicId = this.getPublicIdOfEntity(entityHandle);
    this.fSystemId = this.getSystemIdOfEntity(entityHandle);
    return this.startReadingFromExternalEntity(true, entityHandle);
  }

  private startReadingFromParameterEntity(peName: number, _readerDepth: number, _context: number): boolean {
    const entityHandle = this.lookupParameterEntity(peName);
    if (entityHandle === -1) {
      if (this.events().getValidating()) this.reportRecoverableXMLError(XM.MSG_ENTITY_NOT_DECLARED, XM.VC_ENTITY_DECLARED, peName);
      return false;
    }
    throw new XercesNotModeled("DefaultEntityHandler.startReadingFromParameterEntity (a reference to a declared parameter entity)");
  }

  private startReadingFromInternalEntity(value: number, addSpaces: boolean): void {
    this.fSource = null;
    this.events().startEntityReference(this.fEntityName, this.fEntityType, this.fEntityContext);
    this.fReader = new StringReader(this, this.fErrorReporter, this.fSendCharDataAsCharArray, this.getLineNumber(), this.getColumnNumber(), value, this.fStringPool, addSpaces);
    this.events().sendReaderChangeNotifications(this.fReader, this.fReaderId);
  }

  private startReadingFromExternalEntity(checkForTextDecl: boolean, entityHandle: number): boolean {
    this.events().startEntityReference(this.fEntityName, this.fEntityType, this.fEntityContext);
    let baseSystemId: string | null = null;
    if (entityHandle !== -1) {
      if (this.fEntityType === EH.ENTITYTYPE_EXTERNAL_PE) baseSystemId = nn(this.fParameterEntityPool).getBaseSystemId(entityHandle);
      else baseSystemId = this.fEntityPool.getBaseSystemId(entityHandle);
    }
    if (baseSystemId === null) {
      const rs = this.fReaderStack[this.fReaderStack.length - 1];
      if (rs === undefined) throwJava("EmptyStackException");
      baseSystemId = rs.systemId;
    }
    this.fSystemId = this.expandSystemIdWithBase(this.fSystemId, baseSystemId);
    // fSource = fResolver == null ? null : fResolver.resolveEntity(fPublicId, fSystemId): ADL's parser sets no
    // resolver; the schema parsers do (XMLValidator.Resolver), but no XSD reaches an external entity
    if (this.fResolver !== null) throw new XercesNotModeled("DefaultEntityHandler: an EntityResolver consulted for an external entity");
    this.fSource = { characterStream: null, systemId: this.fSystemId, publicId: null };
    if (this.fPublicId !== null) this.fSource.publicId = this.fPublicId;
    try {
      this.fReader = this.createReader(this.fSource, this.fSystemId);
    } catch (e) {
      if (e instanceof JavaThrowable && (e.javaClass === "MalformedURLException" || e.javaClass === "FileNotFoundException")) {
        const errorSystemId = this.fSystemId;
        this.events().endEntityReference(this.fEntityName, this.fEntityType, this.fEntityContext);
        this.popReader();
        this.popEntity();
        this.fReader = null;
        this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XERCES_IMPLEMENTATION_DOMAIN, IO0, 0, [errorSystemId], EH.ERRORTYPE_FATAL_ERROR);
      } else throw e;
    }
    if (this.fReader === null || !checkForTextDecl) {
      this.events().sendReaderChangeNotifications(this.fReader, this.fReaderId);
      return false;
    }
    const readerId = this.fReaderId;
    this.events().sendReaderChangeNotifications(this.fReader, this.fReaderId);
    let parseTextDecl = this.fReader.lookingAtChar(0x3c, false);
    if (readerId !== this.fReaderId) parseTextDecl = false;
    return parseTextDecl;
  }

  private pushNullReader(): void {
    const rs = new ReaderState();
    if (this.fNullReader === null) this.fNullReader = new NullReader();
    rs.reader = this.fNullReader;
    rs.source = null;
    rs.entityName = -1;
    rs.entityType = -1;
    rs.entityContext = -1;
    rs.publicId = "Null Entity";
    rs.systemId = this.fSystemId;
    rs.readerId = this.fNextReaderId++;
    rs.depth = -1;
    this.fReaderStack.push(rs);
  }

  private pushReader(): void {
    const rs = new ReaderState();
    rs.reader = this.fReader;
    rs.source = this.fSource;
    rs.entityName = this.fEntityName;
    rs.entityType = this.fEntityType;
    rs.entityContext = this.fEntityContext;
    rs.publicId = this.fPublicId;
    rs.systemId = this.fSystemId;
    rs.readerId = this.fReaderId;
    rs.depth = this.fReaderDepth;
    this.fReaderStack.push(rs);
  }

  private popReader(): void {
    const rs = this.fReaderStack.pop();
    if (rs === undefined) throwJava("RuntimeException", "FWK004 cannot happen 19\n19");
    this.fReader = rs.reader;
    this.fSource = rs.source;
    this.fEntityName = rs.entityName;
    this.fEntityType = rs.entityType;
    this.fEntityContext = rs.entityContext;
    this.fPublicId = rs.publicId;
    this.fSystemId = rs.systemId;
    this.fReaderId = rs.readerId;
    this.fReaderDepth = rs.depth;
  }

  startEntityDecl(isPE: boolean, entityName: number): boolean {
    if (!this.pushEntity(isPE, entityName)) {
      const majorCode = isPE ? XM.MSG_RECURSIVE_PEREFERENCE : XM.MSG_RECURSIVE_REFERENCE;
      const args = [this.fStringPool.toString(entityName), this.entityReferencePath(isPE, entityName)];
      this.fErrorReporter.reportError(this.fErrorReporter.getLocator(), XML_DOMAIN, majorCode, XM.WFC_NO_RECURSION, args, EH.ERRORTYPE_FATAL_ERROR);
      return false;
    }
    return true;
  }

  endEntityDecl(): void {
    this.popEntity();
  }

  private pushEntity(isPE: boolean, entityName: number): boolean {
    if (entityName >= 0) {
      for (let i = 0; i < this.fEntityStackDepth; i++) {
        if (this.fEntityNameStack[i] === entityName && this.fEntityTypeStack[i] === (isPE ? 1 : 0)) return false;
      }
    }
    this.fEntityTypeStack[this.fEntityStackDepth] = isPE ? 1 : 0;
    this.fEntityNameStack[this.fEntityStackDepth] = entityName;
    this.fEntityStackDepth++;
    return true;
  }

  private entityReferencePath(isPE: boolean, entityName: number): string {
    let sb = "(top-level)";
    for (let i = 0; i < this.fEntityStackDepth; i++) {
      if (this.fEntityNameStack[i]! >= 0) {
        sb += "-";
        sb += this.fEntityTypeStack[i] === 1 ? "%" : "&";
        sb += this.fStringPool.toString(this.fEntityNameStack[i]!);
        sb += ";";
      }
    }
    sb += "-";
    sb += isPE ? "%" : "&";
    sb += this.fStringPool.toString(entityName);
    sb += ";";
    return sb;
  }

  private popEntity(): void {
    this.fEntityStackDepth--;
  }

  getReaderId(): number {
    return this.fReaderId;
  }

  setReaderDepth(depth: number): void {
    this.fReaderDepth = depth;
  }

  getReaderDepth(): number {
    return this.fReaderDepth;
  }

  getLineNumber(): number {
    return this.fReader === null ? 0 : this.fReader.getLineNumber();
  }

  getColumnNumber(): number {
    return this.fReader === null ? 0 : this.fReader.getColumnNumber();
  }

  changeReaders(): EntityReader {
    this.events().sendEndOfInputNotifications(this.fEntityName, this.fReaderStack.length > 1);
    this.events().endEntityReference(this.fEntityName, this.fEntityType, this.fEntityContext);
    this.popReader();
    this.events().sendReaderChangeNotifications(this.fReader, this.fReaderId);
    this.popEntity();
    return this.fReader!;
  }
}
