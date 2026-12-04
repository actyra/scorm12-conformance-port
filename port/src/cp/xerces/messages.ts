/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/XMLMessages.java and
 * src/org/apache/xerces/utils/ImplementationMessages.java: createMessage), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The codes, fgMessageKeys and the bundle texts are generated from the Java source
 * (XMLMessagesData.ts, ImplementationMessagesData.ts). ListResourceBundle.getString of a key the bundle
 * lacks throws MissingResourceException.
 */
import * as XM from "./XMLMessagesData.ts";
import * as IM from "./ImplementationMessagesData.ts";
import { messageFormat, throwJava, JavaThrowable } from "./java.ts";

export const XML_DOMAIN = "http://www.w3.org/TR/1998/REC-xml-19980210";
export const XMLNS_DOMAIN = "http://www.w3.org/TR/1999/REC-xml-names-19990114";
export const XERCES_IMPLEMENTATION_DOMAIN = "http://www.apache.org/xml/xerces.html";

export const INT_PCN = IM.INT_PCN;
export const INT_DCN = IM.INT_DCN;
export const IO0 = IM.IO0;

function bundle(contents: readonly (readonly [string, string])[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const [k, v] of contents) m.set(k, v);
  return m;
}

const XML_BUNDLE = bundle(XM.CONTENTS);
const IMPL_BUNDLE = bundle(IM.CONTENTS);

function getString(b: Map<string, string>, key: string): string {
  const v = b.get(key);
  if (v === undefined) throwJava("MissingResourceException", "Can't find resource for bundle, key " + key);
  return v;
}

function create(b: Map<string, string>, keys: readonly string[], badMajor: number, formatFailed: number, majorCode: number, args: readonly (string | null)[] | null): string {
  let throwex = false;
  if (majorCode < 0 || majorCode >= keys.length - 1) {
    majorCode = badMajor;
    throwex = true;
  }
  const msgKey = keys[majorCode]!;
  let msg = getString(b, msgKey);
  if (args !== null) {
    try {
      msg = messageFormat(msg, args);
    } catch (e) {
      if (!(e instanceof JavaThrowable)) throw e;
      msg = getString(b, keys[formatFailed]!);
      msg += " " + getString(b, msgKey);
    }
  }
  if (throwex) throwJava("RuntimeException", msg);
  return msg;
}

export class XMLMessages {
  createMessage(majorCode: number, args: readonly (string | null)[] | null): string {
    return create(XML_BUNDLE, XM.fgMessageKeys, XM.MSG_BAD_MAJORCODE, XM.MSG_FORMAT_FAILURE, majorCode, args);
  }
}

export class ImplementationMessages {
  createMessage(majorCode: number, args: readonly (string | null)[] | null): string {
    return create(IMPL_BUNDLE, IM.fgMessageKeys, IM.BAD_MAJORCODE, IM.FORMAT_FAILED, majorCode, args);
  }
}
