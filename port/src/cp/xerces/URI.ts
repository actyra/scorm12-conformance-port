/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/utils/URI.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated (the methods the corpus ran, completely): the static character classes, the constructors
 * URI(String), URI(URI, String), URI(String, String, String, String, String) and the seven-argument one
 * as static factories create_S, create_OS, create_SSSSS, create_SSSISSS (the private no-argument TS
 * constructor only runs the field initializers every Java constructor runs), initialize(URI, String)
 * (initialize_OS), initializeScheme, initializeAuthority, initializePath, getScheme,
 * getSchemeSpecificPart, getUserinfo, getHost, getPort, getPath(), setScheme, setUserinfo, setHost,
 * setPort, setPath, setQueryString, setFragment, toString, isConformantSchemeName, isWellFormedAddress,
 * isDigit, isHex, isAlpha, isAlphanum, isReservedCharacter, isUnreservedCharacter; and the inner class
 * MalformedURIException(String).
 *
 * Never run, so reaching them throws XercesNotModeled: initialize(URI) (the copy taken when the spec is
 * empty or blank and a base is given), getQueryString and getFragment (read from the base when the spec
 * is only a fragment, e.g. "#f"), isGenericURI and isURIString (setQueryString/setFragment with a
 * non-null value). Left out: URI(), URI(URI), URI(String, String), getPath(boolean, boolean),
 * appendPath, equals. Java's getPath is overloaded; only getPath() is translated, under its plain name.
 *
 * Java String.charAt throws StringIndexOutOfBoundsException past the end; every index here is checked
 * by the loops first, as in the Java, except where charAt() below is used.
 */
import { JavaThrowable, XercesNotModeled, javaTrim, throwJava } from "./java.ts";

/** org.apache.xerces.utils.URI.MalformedURIException (extends IOException) */
export class MalformedURIException extends JavaThrowable {
  constructor(p_msg: string | null) {
    super("MalformedURIException", p_msg);
  }
}

/** String.charAt with Java's bounds check */
function charAt(s: string, i: number): number {
  if (i < 0 || i >= s.length) throwJava("StringIndexOutOfBoundsException", "String index out of range: " + i);
  return s.charCodeAt(i);
}

/** a char in a message: Java appends the char itself */
function ch(c: number): string {
  return String.fromCharCode(c);
}

function notModeled(where: string): never {
  throw new XercesNotModeled("URI." + where + " (not run on the corpus; not translated)");
}

/** java.lang.Integer.parseInt for a string of ASCII digits (initializeAuthority checks that first) */
function parseIntDigits(s: string): number {
  // Integer.parseInt: a NumberFormatException when the value does not fit an int
  let result = 0;
  for (let i = 0; i < s.length; i++) {
    result = result * 10 + (s.charCodeAt(i) - 0x30);
    if (result > 2147483647) throwJava("NumberFormatException", "For input string: \"" + s + "\"");
  }
  return result;
}

export class URI {
  /** reserved characters */
  private static readonly RESERVED_CHARACTERS = ";/?:@&=+$,";

  /** URI punctuation mark characters - these, combined with alphanumerics, constitute the "unreserved" characters */
  private static readonly MARK_CHARACTERS = "-_.!~*'() ";

  /** scheme can be composed of alphanumerics and these characters */
  private static readonly SCHEME_CHARACTERS = "+-.";

  /** userinfo can be composed of unreserved, escaped and these characters */
  private static readonly USERINFO_CHARACTERS = ";:&=+$,";

  /** Stores the scheme (usually the protocol) for this URI. */
  private m_scheme: string | null = null;

  /** If specified, stores the userinfo for this URI; otherwise null */
  private m_userinfo: string | null = null;

  /** If specified, stores the host for this URI; otherwise null */
  private m_host: string | null = null;

  /** If specified, stores the port for this URI; otherwise -1 */
  private m_port = -1;

  /** If specified, stores the path for this URI; otherwise null */
  private m_path: string | null = null;

  /** If specified, stores the query string for this URI; otherwise null. */
  private m_queryString: string | null = null;

  /** If specified, stores the fragment for this URI; otherwise null */
  private m_fragment: string | null = null;

  private constructor() {}

  /** URI(String p_uriSpec): this((URI)null, p_uriSpec) */
  static create_S(p_uriSpec: string | null): URI {
    return URI.create_OS(null, p_uriSpec);
  }

  /** URI(URI p_base, String p_uriSpec) */
  static create_OS(p_base: URI | null, p_uriSpec: string | null): URI {
    const u = new URI();
    u.initialize_OS(p_base, p_uriSpec);
    return u;
  }

  /** URI(String p_scheme, String p_host, String p_path, String p_queryString, String p_fragment) */
  static create_SSSSS(p_scheme: string | null, p_host: string | null, p_path: string | null, p_queryString: string | null, p_fragment: string | null): URI {
    return URI.create_SSSISSS(p_scheme, null, p_host, -1, p_path, p_queryString, p_fragment);
  }

  /** URI(String p_scheme, String p_userinfo, String p_host, int p_port, String p_path, String p_queryString, String p_fragment) */
  static create_SSSISSS(
    p_scheme: string | null,
    p_userinfo: string | null,
    p_host: string | null,
    p_port: number,
    p_path: string | null,
    p_queryString: string | null,
    p_fragment: string | null,
  ): URI {
    const u = new URI();
    if (p_scheme === null || javaTrim(p_scheme).length === 0) {
      throw new MalformedURIException("Scheme is required!");
    }

    if (p_host === null) {
      if (p_userinfo !== null) {
        throw new MalformedURIException("Userinfo may not be specified if host is not specified!");
      }
      if (p_port !== -1) {
        throw new MalformedURIException("Port may not be specified if host is not specified!");
      }
    }

    if (p_path !== null) {
      if (p_path.indexOf("?") !== -1 && p_queryString !== null) {
        throw new MalformedURIException("Query string cannot be specified in path and query string!");
      }

      if (p_path.indexOf("#") !== -1 && p_fragment !== null) {
        throw new MalformedURIException("Fragment cannot be specified in both the path and fragment!");
      }
    }

    u.setScheme(p_scheme);
    u.setHost(p_host);
    u.setPort(p_port);
    u.setUserinfo(p_userinfo);
    u.setPath(p_path);
    u.setQueryString(p_queryString);
    u.setFragment(p_fragment);
    return u;
  }

  /** initialize(URI p_other): never run */
  private initialize_O(_p_other: URI | null): void {
    notModeled("initialize(URI)");
  }

  /**
   * Initializes this URI from a base URI and a URI specification string. See RFC 2396 Section 4 and
   * Appendix B for specifications on parsing the URI and Section 5 for specifications on resolving
   * relative URIs and relative paths.
   */
  private initialize_OS(p_base: URI | null, p_uriSpec: string | null): void {
    if (p_base === null && (p_uriSpec === null || javaTrim(p_uriSpec).length === 0)) {
      throw new MalformedURIException("Cannot initialize URI with empty parameters.");
    }

    // just make a copy of the base if spec is empty
    if (p_uriSpec === null || javaTrim(p_uriSpec).length === 0) {
      this.initialize_O(p_base);
      return;
    }

    const uriSpec = javaTrim(p_uriSpec);
    const uriSpecLen = uriSpec.length;
    let index = 0;

    // Check for scheme, which must be before '/', '?' or '#'. Also handle
    // names with DOS drive letters ('D:'), so 1-character schemes are not
    // allowed.
    const colonIdx = uriSpec.indexOf(":");
    const slashIdx = uriSpec.indexOf("/");
    const queryIdx = uriSpec.indexOf("?");
    const fragmentIdx = uriSpec.indexOf("#");

    if (colonIdx < 2 || (colonIdx > slashIdx && slashIdx !== -1) || (colonIdx > queryIdx && queryIdx !== -1) || (colonIdx > fragmentIdx && fragmentIdx !== -1)) {
      // A standalone base is a valid URI according to spec
      if (p_base === null && fragmentIdx !== 0) {
        throw new MalformedURIException("No scheme found in URI.");
      }
    } else {
      this.initializeScheme(uriSpec);
      index = this.m_scheme!.length + 1;
    }

    // two slashes means generic URI syntax, so we get the authority
    if (index + 1 < uriSpecLen && uriSpec.substring(index).startsWith("//")) {
      index += 2;
      const startPos = index;

      // get authority - everything up to path, query or fragment
      let testChar = 0;
      while (index < uriSpecLen) {
        testChar = uriSpec.charCodeAt(index);
        if (testChar === 0x2f || testChar === 0x3f || testChar === 0x23) {
          break;
        }
        index++;
      }

      // if we found authority, parse it out, otherwise we set the
      // host to empty string
      if (index > startPos) {
        this.initializeAuthority(uriSpec.substring(startPos, index));
      } else {
        this.m_host = "";
      }
    }

    this.initializePath(uriSpec.substring(index));

    // Resolve relative URI to base URI - see RFC 2396 Section 5.2
    // In some cases, it might make more sense to throw an exception
    // (when scheme is specified is the string spec and the base URI
    // is also specified, for example), but we're just following the
    // RFC specifications
    if (p_base !== null) {
      // check to see if this is the current doc - RFC 2396 5.2 #2
      // note that this is slightly different from the RFC spec in that
      // we don't include the check for query string being null
      // - this handles cases where the urispec is just a query
      // string or a fragment (e.g. "?y" or "#s") -
      // see <http://www.ics.uci.edu/~fielding/url/test1.html> which
      // identified this as a bug in the RFC
      if (this.m_path!.length === 0 && this.m_scheme === null && this.m_host === null) {
        this.m_scheme = p_base.getScheme();
        this.m_userinfo = p_base.getUserinfo();
        this.m_host = p_base.getHost();
        this.m_port = p_base.getPort();
        this.m_path = p_base.getPath();

        if (this.m_queryString === null) {
          this.m_queryString = p_base.getQueryString();
        }
        return;
      }

      // check for scheme - RFC 2396 5.2 #3
      // if we found a scheme, it means absolute URI, so we're done
      if (this.m_scheme === null) {
        this.m_scheme = p_base.getScheme();
      } else {
        return;
      }

      // check for authority - RFC 2396 5.2 #4
      // if we found a host, then we've got a network path, so we're done
      if (this.m_host === null) {
        this.m_userinfo = p_base.getUserinfo();
        this.m_host = p_base.getHost();
        this.m_port = p_base.getPort();
      } else {
        return;
      }

      // check for absolute path - RFC 2396 5.2 #5
      if (this.m_path!.length > 0 && this.m_path!.startsWith("/")) {
        return;
      }

      // if we get to this point, we need to resolve relative path
      // RFC 2396 5.2 #6
      let path = "";
      const basePath = p_base.getPath();

      // 6a - get all but the last segment of the base URI path
      if (basePath !== null) {
        const lastSlash = basePath.lastIndexOf("/");
        if (lastSlash !== -1) {
          path = basePath.substring(0, lastSlash + 1);
        }
      }

      // 6b - append the relative URI path
      path = path.concat(this.m_path!);

      // 6c - remove all "./" where "." is a complete path segment
      index = -1;
      while ((index = path.indexOf("/./")) !== -1) {
        path = path.substring(0, index + 1).concat(path.substring(index + 3));
      }

      // 6d - remove "." if path ends with "." as a complete path segment
      if (path.endsWith("/.")) {
        path = path.substring(0, path.length - 1);
      }

      // 6e - remove all "<segment>/../" where "<segment>" is a complete
      // path segment not equal to ".."
      index = 1;
      let segIndex = -1;

      while ((index = path.indexOf("/../", index)) > 0) {
        // String.lastIndexOf(ch, fromIndex): a negative fromIndex finds nothing (JS would clamp it to 0)
        segIndex = index - 1 < 0 ? -1 : path.lastIndexOf("/", index - 1);
        if (segIndex !== -1 && path.substring(segIndex + 1, index) !== "..") {
          path = path.substring(0, segIndex).concat(path.substring(index + 3));
          index = segIndex;
        } else {
          index += 4;
        }
      }

      // 6f - remove ending "<segment>/.." where "<segment>" is a
      // complete path segment
      if (path.endsWith("/..")) {
        index = path.length - 3;
        segIndex = index - 1 < 0 ? -1 : path.lastIndexOf("/", index - 1);
        if (segIndex !== -1 && path.substring(segIndex + 1, index) !== "..") {
          path = path.substring(0, segIndex + 1);
        }
      }

      this.m_path = path;
    }
  }

  /** Initialize the scheme for this URI from a URI string spec. */
  private initializeScheme(p_uriSpec: string): void {
    const uriSpecLen = p_uriSpec.length;
    let index = 0;
    let scheme: string | null = null;
    let testChar = 0;

    while (index < uriSpecLen) {
      testChar = p_uriSpec.charCodeAt(index);
      if (testChar === 0x3a || testChar === 0x2f || testChar === 0x3f || testChar === 0x23) {
        break;
      }
      index++;
    }
    scheme = p_uriSpec.substring(0, index);

    if (scheme.length === 0) {
      throw new MalformedURIException("No scheme found in URI.");
    } else {
      this.setScheme(scheme);
    }
  }

  /** Initialize the authority (userinfo, host and port) for this URI from a URI string spec. */
  private initializeAuthority(p_uriSpec: string): void {
    let index = 0;
    let start = 0;
    const end = p_uriSpec.length;
    let testChar = 0;
    let userinfo: string | null = null;

    // userinfo is everything up @
    if (p_uriSpec.indexOf("@", start) !== -1) {
      while (index < end) {
        testChar = p_uriSpec.charCodeAt(index);
        if (testChar === 0x40) {
          break;
        }
        index++;
      }
      userinfo = p_uriSpec.substring(start, index);
      index++;
    }

    // host is everything up to ':'
    let host: string | null = null;
    start = index;
    while (index < end) {
      testChar = p_uriSpec.charCodeAt(index);
      if (testChar === 0x3a) {
        break;
      }
      index++;
    }
    host = p_uriSpec.substring(start, index);
    let port = -1;
    if (host.length > 0) {
      // port
      if (testChar === 0x3a) {
        index++;
        start = index;
        while (index < end) {
          index++;
        }
        const portStr = p_uriSpec.substring(start, index);
        if (portStr.length > 0) {
          for (let i = 0; i < portStr.length; i++) {
            if (!URI.isDigit(portStr.charCodeAt(i))) {
              throw new MalformedURIException(portStr + " is invalid. Port should only contain digits!");
            }
          }
          try {
            port = parseIntDigits(portStr);
          } catch (nfe) {
            if (!(nfe instanceof JavaThrowable && nfe.isA("NumberFormatException"))) throw nfe;
            // can't happen
          }
        }
      }
    }
    this.setHost(host);
    this.setPort(port);
    this.setUserinfo(userinfo);
  }

  /** Initialize the path for this URI from a URI string spec. */
  private initializePath(p_uriSpec: string | null): void {
    if (p_uriSpec === null) {
      throw new MalformedURIException("Cannot initialize path from null string!");
    }

    let index = 0;
    let start = 0;
    const end = p_uriSpec.length;
    let testChar = 0;

    // path - everything up to query string or fragment
    while (index < end) {
      testChar = p_uriSpec.charCodeAt(index);
      if (testChar === 0x3f || testChar === 0x23) {
        break;
      }
      // check for valid escape sequence
      if (testChar === 0x25) {
        if (index + 2 >= end || !URI.isHex(charAt(p_uriSpec, index + 1)) || !URI.isHex(charAt(p_uriSpec, index + 2))) {
          throw new MalformedURIException("Path contains invalid escape sequence!");
        }
      } else if (!URI.isReservedCharacter(testChar) && !URI.isUnreservedCharacter(testChar)) {
        throw new MalformedURIException("Path contains invalid character: " + ch(testChar));
      }
      index++;
    }
    this.m_path = p_uriSpec.substring(start, index);

    // query - starts with ? and up to fragment or end
    if (testChar === 0x3f) {
      index++;
      start = index;
      while (index < end) {
        testChar = p_uriSpec.charCodeAt(index);
        if (testChar === 0x23) {
          break;
        }
        if (testChar === 0x25) {
          if (index + 2 >= end || !URI.isHex(charAt(p_uriSpec, index + 1)) || !URI.isHex(charAt(p_uriSpec, index + 2))) {
            throw new MalformedURIException("Query string contains invalid escape sequence!");
          }
        } else if (!URI.isReservedCharacter(testChar) && !URI.isUnreservedCharacter(testChar)) {
          throw new MalformedURIException("Query string contains invalid character:" + ch(testChar));
        }
        index++;
      }
      this.m_queryString = p_uriSpec.substring(start, index);
    }

    // fragment - starts with #
    if (testChar === 0x23) {
      index++;
      start = index;
      while (index < end) {
        testChar = p_uriSpec.charCodeAt(index);

        if (testChar === 0x25) {
          if (index + 2 >= end || !URI.isHex(charAt(p_uriSpec, index + 1)) || !URI.isHex(charAt(p_uriSpec, index + 2))) {
            throw new MalformedURIException("Fragment contains invalid escape sequence!");
          }
        } else if (!URI.isReservedCharacter(testChar) && !URI.isUnreservedCharacter(testChar)) {
          throw new MalformedURIException("Fragment contains invalid character:" + ch(testChar));
        }
        index++;
      }
      this.m_fragment = p_uriSpec.substring(start, index);
    }
  }

  /** Get the scheme for this URI. */
  getScheme(): string | null {
    return this.m_scheme;
  }

  /** Get the scheme-specific part for this URI (everything following the scheme and ':'). */
  getSchemeSpecificPart(): string {
    let schemespec = "";

    if (this.m_userinfo !== null || this.m_host !== null || this.m_port !== -1) {
      schemespec += "//";
    }

    if (this.m_userinfo !== null) {
      schemespec += this.m_userinfo;
      schemespec += "@";
    }

    if (this.m_host !== null) {
      schemespec += this.m_host;
    }

    if (this.m_port !== -1) {
      schemespec += ":";
      schemespec += String(this.m_port);
    }

    if (this.m_path !== null) {
      schemespec += this.m_path;
    }

    if (this.m_queryString !== null) {
      schemespec += "?";
      schemespec += this.m_queryString;
    }

    if (this.m_fragment !== null) {
      schemespec += "#";
      schemespec += this.m_fragment;
    }

    return schemespec;
  }

  /** Get the userinfo for this URI. */
  getUserinfo(): string | null {
    return this.m_userinfo;
  }

  /** Get the host for this URI. */
  getHost(): string | null {
    return this.m_host;
  }

  /** Get the port for this URI. */
  getPort(): number {
    return this.m_port;
  }

  /** Get the path for this URI. (Java's getPath() overload; getPath(boolean, boolean) is not translated) */
  getPath(): string | null {
    return this.m_path;
  }

  /** getQueryString(): never run */
  getQueryString(): string | null {
    return notModeled("getQueryString");
  }

  /** getFragment(): never run */
  getFragment(): string | null {
    return notModeled("getFragment");
  }

  /** Set the scheme for this URI. The scheme is converted to lowercase before it is set. */
  setScheme(p_scheme: string | null): void {
    if (p_scheme === null) {
      throw new MalformedURIException("Cannot set scheme from null string!");
    }
    if (!URI.isConformantSchemeName(p_scheme)) {
      throw new MalformedURIException("The scheme is not conformant.");
    }

    // String.toLowerCase(): the scheme is ASCII alphanumerics and "+-." (isConformantSchemeName)
    this.m_scheme = p_scheme.toLowerCase();
  }

  /** Set the userinfo for this URI. If a non-null value is passed in and the host value is null, then an exception is thrown. */
  setUserinfo(p_userinfo: string | null): void {
    if (p_userinfo === null) {
      this.m_userinfo = null;
    } else {
      if (this.m_host === null) {
        throw new MalformedURIException("Userinfo cannot be set when host is null!");
      }

      // userinfo can contain alphanumerics, mark characters, escaped
      // and ';',':','&','=','+','$',','
      let index = 0;
      const end = p_userinfo.length;
      let testChar = 0;
      while (index < end) {
        testChar = p_userinfo.charCodeAt(index);
        if (testChar === 0x25) {
          if (index + 2 >= end || !URI.isHex(charAt(p_userinfo, index + 1)) || !URI.isHex(charAt(p_userinfo, index + 2))) {
            throw new MalformedURIException("Userinfo contains invalid escape sequence!");
          }
        } else if (!URI.isUnreservedCharacter(testChar) && URI.USERINFO_CHARACTERS.indexOf(ch(testChar)) === -1) {
          throw new MalformedURIException("Userinfo contains invalid character:" + ch(testChar));
        }
        index++;
      }
    }
    this.m_userinfo = p_userinfo;
  }

  /**
   * Set the host for this URI. If null is passed in, the userinfo field is also set to null and the
   * port is set to -1.
   */
  setHost(p_host: string | null): void {
    if (p_host === null || javaTrim(p_host).length === 0) {
      this.m_host = p_host;
      this.m_userinfo = null;
      this.m_port = -1;
    } else if (!URI.isWellFormedAddress(p_host)) {
      throw new MalformedURIException("Host is not a well formed address!");
    }
    this.m_host = p_host;
  }

  /** Set the port for this URI. -1 is used to indicate that the port is not specified. */
  setPort(p_port: number): void {
    if (p_port >= 0 && p_port <= 65535) {
      if (this.m_host === null) {
        throw new MalformedURIException("Port cannot be set when host is null!");
      }
    } else if (p_port !== -1) {
      throw new MalformedURIException("Invalid port number!");
    }
    this.m_port = p_port;
  }

  /** Set the path for this URI. If the supplied path is null, then the query string and fragment are set to null as well. */
  setPath(p_path: string | null): void {
    if (p_path === null) {
      this.m_path = null;
      this.m_queryString = null;
      this.m_fragment = null;
    } else {
      this.initializePath(p_path);
    }
  }

  /** Set the query string for this URI. */
  setQueryString(p_queryString: string | null): void {
    if (p_queryString === null) {
      this.m_queryString = null;
    } else if (!this.isGenericURI()) {
      throw new MalformedURIException("Query string can only be set for a generic URI!");
    } else if (this.getPath() === null) {
      throw new MalformedURIException("Query string cannot be set when path is null!");
    } else if (!URI.isURIString(p_queryString)) {
      throw new MalformedURIException("Query string contains invalid character!");
    } else {
      this.m_queryString = p_queryString;
    }
  }

  /** Set the fragment for this URI. */
  setFragment(p_fragment: string | null): void {
    if (p_fragment === null) {
      this.m_fragment = null;
    } else if (!this.isGenericURI()) {
      throw new MalformedURIException("Fragment can only be set for a generic URI!");
    } else if (this.getPath() === null) {
      throw new MalformedURIException("Fragment cannot be set when path is null!");
    } else if (!URI.isURIString(p_fragment)) {
      throw new MalformedURIException("Fragment contains invalid character!");
    } else {
      this.m_fragment = p_fragment;
    }
  }

  /** Get the URI as a string specification. See RFC 2396 Section 5.2. */
  toString(): string {
    let uriSpecString = "";

    if (this.m_scheme !== null) {
      uriSpecString += this.m_scheme;
      uriSpecString += ":";
    }
    uriSpecString += this.getSchemeSpecificPart();
    return uriSpecString;
  }

  /** isGenericURI(): never run */
  isGenericURI(): boolean {
    return notModeled("isGenericURI");
  }

  /** Determine whether a scheme conforms to the rules for a scheme name. A scheme is conformant if it starts with an alphanumeric, and contains only alphanumerics, '+','-' and '.'. */
  static isConformantSchemeName(p_scheme: string | null): boolean {
    if (p_scheme === null || javaTrim(p_scheme).length === 0) {
      return false;
    }

    if (!URI.isAlpha(charAt(p_scheme, 0))) {
      return false;
    }

    let testChar: number;
    for (let i = 1; i < p_scheme.length; i++) {
      testChar = p_scheme.charCodeAt(i);
      if (!URI.isAlphanum(testChar) && URI.SCHEME_CHARACTERS.indexOf(ch(testChar)) === -1) {
        return false;
      }
    }

    return true;
  }

  /**
   * Determine whether a string is syntactically capable of representing a valid IPv4 address or the
   * domain name of a network host. A valid IPv4 address consists of four decimal digit groups separated
   * by a '.'. A hostname consists of domain labels (each of which must begin and end with an alphanumeric
   * but may contain '-') separated & by a '.'. See RFC 2396 Section 3.2.2.
   *
   * The Java reads p_address (untrimmed) for the digit test on the rightmost label and address (trimmed)
   * everywhere else; kept.
   */
  static isWellFormedAddress(p_address: string | null): boolean {
    if (p_address === null) {
      return false;
    }

    const address = javaTrim(p_address);
    const addrLength = address.length;
    if (addrLength === 0 || addrLength > 255) {
      return false;
    }

    if (address.startsWith(".") || address.startsWith("-")) {
      return false;
    }

    // rightmost domain label starting with digit indicates IP address
    // since top level domain label can only start with an alpha
    // see RFC 2396 Section 3.2.2
    let index = address.lastIndexOf(".");
    if (address.endsWith(".")) {
      index = address.substring(0, index).lastIndexOf(".");
    }

    if (index + 1 < addrLength && URI.isDigit(charAt(p_address, index + 1))) {
      let testChar: number;
      let numDots = 0;

      // make sure that 1) we see only digits and dot separators, 2) that
      // any dot separator is preceded and followed by a digit and
      // 3) that we find 3 dots
      for (let i = 0; i < addrLength; i++) {
        testChar = address.charCodeAt(i);
        if (testChar === 0x2e) {
          if (!URI.isDigit(charAt(address, i - 1)) || (i + 1 < addrLength && !URI.isDigit(charAt(address, i + 1)))) {
            return false;
          }
          numDots++;
        } else if (!URI.isDigit(testChar)) {
          return false;
        }
      }
      if (numDots !== 3) {
        return false;
      }
    } else {
      // domain labels can contain alphanumerics and '-"
      // but must start and end with an alphanumeric
      let testChar: number;

      for (let i = 0; i < addrLength; i++) {
        testChar = address.charCodeAt(i);
        if (testChar === 0x2e) {
          if (!URI.isAlphanum(charAt(address, i - 1))) {
            return false;
          }
          if (i + 1 < addrLength && !URI.isAlphanum(charAt(address, i + 1))) {
            return false;
          }
        } else if (!URI.isAlphanum(testChar) && testChar !== 0x2d) {
          return false;
        }
      }
    }
    return true;
  }

  /** Determine whether a char is a digit. */
  private static isDigit(p_char: number): boolean {
    return p_char >= 0x30 && p_char <= 0x39;
  }

  /** Determine whether a character is a hexadecimal character. */
  private static isHex(p_char: number): boolean {
    return URI.isDigit(p_char) || (p_char >= 0x61 && p_char <= 0x66) || (p_char >= 0x41 && p_char <= 0x46);
  }

  /** Determine whether a char is an alphabetic character: a-z or A-Z */
  private static isAlpha(p_char: number): boolean {
    return (p_char >= 0x61 && p_char <= 0x7a) || (p_char >= 0x41 && p_char <= 0x5a);
  }

  /** Determine whether a char is an alphanumeric: 0-9, a-z or A-Z */
  private static isAlphanum(p_char: number): boolean {
    return URI.isAlpha(p_char) || URI.isDigit(p_char);
  }

  /** Determine whether a character is a reserved character: ';', '/', '?', ':', '@', '&', '=', '+', '$' or ',' */
  private static isReservedCharacter(p_char: number): boolean {
    return URI.RESERVED_CHARACTERS.indexOf(ch(p_char)) !== -1;
  }

  /** Determine whether a char is an unreserved character. */
  private static isUnreservedCharacter(p_char: number): boolean {
    return URI.isAlphanum(p_char) || URI.MARK_CHARACTERS.indexOf(ch(p_char)) !== -1;
  }

  /** isURIString(String): never run */
  private static isURIString(_p_uric: string | null): boolean {
    return notModeled("isURIString");
  }
}
