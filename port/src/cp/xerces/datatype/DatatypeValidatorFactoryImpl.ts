/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/datatype/DatatypeValidatorFactoryImpl.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * Translated: the constructor, initializeDTDRegistry, expandRegistryToFullSchemaSet, resetRegistry,
 * createDatatypeValidator(String, DatatypeValidator, Hashtable, boolean) (createDatatypeValidator_SOOZ),
 * getDatatypeValidator, createSchemaDatatypeValidator, createDTDDatatypeValidator,
 * createSchemaValidator, the three register methods, and the reflective
 * createDatatypeValidator(Constructor, Object[]) (createDatatypeValidator_OO). The union
 * createDatatypeValidator(String, Vector) (createDatatypeValidator_SO) never ran: it throws
 * XercesNotModeled. The three registries are java.util.Hashtables: JavaHashtable, with the Java's
 * initial capacities, every insertion in source order.
 *
 * Reflection: createSchemaValidator takes base.getClass().getConstructor(DatatypeValidator,
 * Hashtable, boolean) and calls it with {base, facets, Boolean.FALSE}. Here that is VALIDATOR_CONSTRUCTORS,
 * a table from the runtime class of base to a function taking the same arguments in the same order. A
 * class whose three-argument constructor never ran (AnySimpleType, Base64Binary, HexBinary, Duration,
 * the date/time types, Union) maps to a function that throws XercesNotModeled; a class not in the table
 * at all (every DatatypeValidator here is one of them) throws XercesNotModeled too, standing for the
 * NoSuchMethodException branch. Constructor.newInstance wraps whatever the constructor throws in an
 * InvocationTargetException, which createDatatypeValidator_OO turns into an
 * InvalidDatatypeFacetException carrying the target's getMessage(): here any JavaThrowable is wrapped;
 * XercesNotModeled and other non-Java errors pass through. The InstantiationException,
 * IllegalAccessException and IllegalArgumentException branches cannot be reached (every table entry is
 * a public constructor of a concrete class, called with the right argument types) and only print in debug
 * mode anyway.
 *
 * The InvalidDatatypeFacetException catch of initializeDTDRegistry and expandRegistryToFullSchemaSet
 * prints a stack trace and carries on; the print is not modeled, the swallowing is.
 */
import { AbstractStringValidator } from "./AbstractStringValidator.ts";
import { AnySimpleType } from "./AnySimpleType.ts";
import { AnyURIDatatypeValidator } from "./AnyURIDatatypeValidator.ts";
import { Base64BinaryDatatypeValidator } from "./Base64BinaryDatatypeValidator.ts";
import { BooleanDatatypeValidator } from "./BooleanDatatypeValidator.ts";
import type { DatatypeValidator } from "./DatatypeValidator.ts";
import { DateDatatypeValidator } from "./DateDatatypeValidator.ts";
import { DateTimeDatatypeValidator } from "./DateTimeDatatypeValidator.ts";
import { DayDatatypeValidator } from "./DayDatatypeValidator.ts";
import { DecimalDatatypeValidator } from "./DecimalDatatypeValidator.ts";
import { DoubleDatatypeValidator } from "./DoubleDatatypeValidator.ts";
import { DurationDatatypeValidator } from "./DurationDatatypeValidator.ts";
import { ENTITYDatatypeValidator } from "./ENTITYDatatypeValidator.ts";
import { FloatDatatypeValidator } from "./FloatDatatypeValidator.ts";
import { HexBinaryDatatypeValidator } from "./HexBinaryDatatypeValidator.ts";
import { IDDatatypeValidator } from "./IDDatatypeValidator.ts";
import { IDREFDatatypeValidator } from "./IDREFDatatypeValidator.ts";
import { InvalidDatatypeFacetException } from "./InvalidDatatypeFacetException.ts";
import { ListDatatypeValidator } from "./ListDatatypeValidator.ts";
import { MonthDatatypeValidator } from "./MonthDatatypeValidator.ts";
import { MonthDayDatatypeValidator } from "./MonthDayDatatypeValidator.ts";
import { NOTATIONDatatypeValidator } from "./NOTATIONDatatypeValidator.ts";
import { QNameDatatypeValidator } from "./QNameDatatypeValidator.ts";
import { StringDatatypeValidator } from "./StringDatatypeValidator.ts";
import { TimeDatatypeValidator } from "./TimeDatatypeValidator.ts";
import { YearDatatypeValidator } from "./YearDatatypeValidator.ts";
import { YearMonthDatatypeValidator } from "./YearMonthDatatypeValidator.ts";
import { castString, notModeled } from "./AbstractDatatypeValidator.ts";
import * as SchemaSymbols from "../schema/SchemaSymbols.ts";
import { JavaHashtable, JavaThrowable, npe, XercesNotModeled } from "../java.ts";

type Facets = JavaHashtable<string, unknown>;

/** java.lang.reflect.Constructor(DatatypeValidator, Hashtable, boolean) of a validator class */
export type ValidatorConstructor = (base: DatatypeValidator | null, facets: Facets | null, derivedByList: boolean) => DatatypeValidator;

function uncovered(cls: string): ValidatorConstructor {
  return () => notModeled(cls + "(DatatypeValidator, Hashtable, boolean)");
}

/** base.getClass().getConstructor(DatatypeValidator.class, Hashtable.class, boolean.class) */
const VALIDATOR_CONSTRUCTORS = new Map<Function, ValidatorConstructor>([
  [StringDatatypeValidator, (b, f, l) => new StringDatatypeValidator(b, f, l)],
  [IDDatatypeValidator, (b, f, l) => new IDDatatypeValidator(b, f, l)],
  [IDREFDatatypeValidator, (b, f, l) => new IDREFDatatypeValidator(b, f, l)],
  [ENTITYDatatypeValidator, (b, f, l) => new ENTITYDatatypeValidator(b, f, l)],
  [NOTATIONDatatypeValidator, (b, f, l) => new NOTATIONDatatypeValidator(b, f, l)],
  [AnyURIDatatypeValidator, (b, f, l) => new AnyURIDatatypeValidator(b, f, l)],
  [QNameDatatypeValidator, (b, f, l) => new QNameDatatypeValidator(b, f, l)],
  [BooleanDatatypeValidator, (b, f, l) => new BooleanDatatypeValidator(b, f, l)],
  [DecimalDatatypeValidator, (b, f, l) => new DecimalDatatypeValidator(b, f, l)],
  [DoubleDatatypeValidator, (b, f, l) => new DoubleDatatypeValidator(b, f, l)],
  [FloatDatatypeValidator, (b, f, l) => new FloatDatatypeValidator(b, f, l)],
  [ListDatatypeValidator, (b, f, l) => new ListDatatypeValidator(b, f, l)],
  [AnySimpleType, uncovered("AnySimpleType")],
  [Base64BinaryDatatypeValidator, uncovered("Base64BinaryDatatypeValidator")],
  [HexBinaryDatatypeValidator, uncovered("HexBinaryDatatypeValidator")],
  [DurationDatatypeValidator, uncovered("DurationDatatypeValidator")],
  [DayDatatypeValidator, uncovered("DayDatatypeValidator")],
  [TimeDatatypeValidator, uncovered("TimeDatatypeValidator")],
  [DateTimeDatatypeValidator, uncovered("DateTimeDatatypeValidator")],
  [DateDatatypeValidator, uncovered("DateDatatypeValidator")],
  [MonthDayDatatypeValidator, uncovered("MonthDayDatatypeValidator")],
  [YearMonthDatatypeValidator, uncovered("YearMonthDatatypeValidator")],
  [YearDatatypeValidator, uncovered("YearDatatypeValidator")],
  [MonthDatatypeValidator, uncovered("MonthDatatypeValidator")],
]);

export class DatatypeValidatorFactoryImpl {
  private static readonly fDebug = false;
  private fRegistry: JavaHashtable<string, DatatypeValidator>;
  private fDTDDatatypeRegistry: JavaHashtable<string, DatatypeValidator>;
  private fSchemaDatatypeRegistry: JavaHashtable<string, DatatypeValidator>;

  /** 0 -> not expanded, 1-> dtd registry ready, 2 -> schema registry ready */
  private fRegistryExpanded = 0;

  /**
   * fSchemaValidation allows to determine between different parse() calls what registy can be
   * accessable (e.g only DTDRegistry): 0 -> dtd validation, 1->schema validation
   */
  private fSchemaValidation = 0;

  constructor() {
    // registry for user-defined datatypes
    this.fRegistry = new JavaHashtable<string, DatatypeValidator>(30);

    // schema has total of 44 datatypes: primitive and derived
    // note: for schema validation we always instantiate DTDDatatypes as well..
    this.fSchemaDatatypeRegistry = new JavaHashtable<string, DatatypeValidator>(40);
    // dtd has total of 9 datatypes
    this.fDTDDatatypeRegistry = new JavaHashtable<string, DatatypeValidator>(10);
  }

  /** Initializes fDTDRegistry with (9) DTD related datatypes . */
  initializeDTDRegistry(): void {
    // Register Primitive Datatypes

    if (this.fRegistryExpanded === 0) {
      // Core datatypes shared by DTD attributes and Schema
      try {
        this.fDTDDatatypeRegistry.put("string", new StringDatatypeValidator());
        this.fDTDDatatypeRegistry.put("ID", new IDDatatypeValidator());
        this.fDTDDatatypeRegistry.put("IDREF", new IDREFDatatypeValidator());
        this.fDTDDatatypeRegistry.put("ENTITY", new ENTITYDatatypeValidator());
        this.fDTDDatatypeRegistry.put("NOTATION", new NOTATIONDatatypeValidator());

        this.createDTDDatatypeValidator("IDREFS", new IDREFDatatypeValidator(), null, true);

        this.createDTDDatatypeValidator("ENTITIES", new ENTITYDatatypeValidator(), null, true);

        const facets = new JavaHashtable<string, unknown>(2);
        facets.put(AbstractStringValidator.FACET_SPECIAL_TOKEN, AbstractStringValidator.SPECIAL_TOKEN_NMTOKEN);
        facets.put(SchemaSymbols.ELT_WHITESPACE, SchemaSymbols.ATT_COLLAPSE);
        this.createDTDDatatypeValidator("NMTOKEN", new StringDatatypeValidator(), facets, false);

        this.createDTDDatatypeValidator("NMTOKENS", this.getDatatypeValidator("NMTOKEN"), null, true);
        this.fRegistryExpanded = 1;
      } catch (ex) {
        if (!(ex instanceof JavaThrowable && ex.isA("InvalidDatatypeFacetException"))) throw ex;
        // ex.printStackTrace(): not modeled
      }
    }
  }

  /**
   * Initializes fSchemaDatatypeRegistry with schema primitive and derived datatypes. See W3C Schema
   * Datatype REC. If DTD registry is not initialized yet, this method will initialize it as well.
   */
  expandRegistryToFullSchemaSet(): void {
    this.fSchemaValidation = 1;
    // Register Primitive Datatypes
    if (this.fRegistryExpanded !== 2) {
      try {
        // REVISIT: we want to create datatypes lazily
        //          esspecially for the types that are not often used
        this.fSchemaDatatypeRegistry.put("anySimpleType", new AnySimpleType());
        this.fSchemaDatatypeRegistry.put("boolean", new BooleanDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("float", new FloatDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("double", new DoubleDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("decimal", new DecimalDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("hexBinary", new HexBinaryDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("base64Binary", new Base64BinaryDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("anyURI", new AnyURIDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("QName", new QNameDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("duration", new DurationDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("gDay", new DayDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("time", new TimeDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("dateTime", new DateTimeDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("date", new DateDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("gMonthDay", new MonthDayDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("gYearMonth", new YearMonthDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("gYear", new YearDatatypeValidator());
        this.fSchemaDatatypeRegistry.put("gMonth", new MonthDatatypeValidator());

        if (this.fRegistryExpanded === 0) {
          this.initializeDTDRegistry(); // Initialize common Schema/DTD Datatype validator set if not already initialized
        }

        const facets = new JavaHashtable<string, unknown>(2);
        facets.put(SchemaSymbols.ELT_WHITESPACE, SchemaSymbols.ATT_REPLACE);
        this.createSchemaDatatypeValidator("normalizedString", this.getDatatypeValidator("string"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_WHITESPACE, SchemaSymbols.ATT_COLLAPSE);
        this.createSchemaDatatypeValidator("token", this.getDatatypeValidator("string"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_WHITESPACE, SchemaSymbols.ATT_COLLAPSE);
        facets.put(SchemaSymbols.ELT_PATTERN, "([a-zA-Z]{2}|[iI]-[a-zA-Z]+|[xX]-[a-zA-Z]+)(-[a-zA-Z]+)*");
        this.createSchemaDatatypeValidator("language", this.getDatatypeValidator("string"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_WHITESPACE, SchemaSymbols.ATT_COLLAPSE);
        facets.put(AbstractStringValidator.FACET_SPECIAL_TOKEN, AbstractStringValidator.SPECIAL_TOKEN_NAME);
        this.createSchemaDatatypeValidator("Name", this.getDatatypeValidator("string"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_WHITESPACE, SchemaSymbols.ATT_COLLAPSE);
        facets.put(AbstractStringValidator.FACET_SPECIAL_TOKEN, AbstractStringValidator.SPECIAL_TOKEN_NCNAME);
        this.createSchemaDatatypeValidator("NCName", this.getDatatypeValidator("string"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_FRACTIONDIGITS, "0");
        this.createSchemaDatatypeValidator("integer", this.getDatatypeValidator("decimal"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "0");
        this.createSchemaDatatypeValidator("nonPositiveInteger", this.getDatatypeValidator("integer"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "-1");
        this.createSchemaDatatypeValidator("negativeInteger", this.getDatatypeValidator("nonPositiveInteger"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "9223372036854775807");
        facets.put(SchemaSymbols.ELT_MININCLUSIVE, "-9223372036854775808");
        this.createSchemaDatatypeValidator("long", this.getDatatypeValidator("integer"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "2147483647");
        facets.put(SchemaSymbols.ELT_MININCLUSIVE, "-2147483648");
        this.createSchemaDatatypeValidator("int", this.getDatatypeValidator("long"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "32767");
        facets.put(SchemaSymbols.ELT_MININCLUSIVE, "-32768");
        this.createSchemaDatatypeValidator("short", this.getDatatypeValidator("int"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "127");
        facets.put(SchemaSymbols.ELT_MININCLUSIVE, "-128");
        this.createSchemaDatatypeValidator("byte", this.getDatatypeValidator("short"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MININCLUSIVE, "0");
        this.createSchemaDatatypeValidator("nonNegativeInteger", this.getDatatypeValidator("integer"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "18446744073709551615");
        this.createSchemaDatatypeValidator("unsignedLong", this.getDatatypeValidator("nonNegativeInteger"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "4294967295");
        this.createSchemaDatatypeValidator("unsignedInt", this.getDatatypeValidator("unsignedLong"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "65535");
        this.createSchemaDatatypeValidator("unsignedShort", this.getDatatypeValidator("unsignedInt"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MAXINCLUSIVE, "255");
        this.createSchemaDatatypeValidator("unsignedByte", this.getDatatypeValidator("unsignedShort"), facets, false);

        facets.clear();
        facets.put(SchemaSymbols.ELT_MININCLUSIVE, "1");
        this.createSchemaDatatypeValidator("positiveInteger", this.getDatatypeValidator("nonNegativeInteger"), facets, false);

        // in the case of schema, ID/IDREF are of type NCNAME
        DatatypeValidatorFactoryImpl.castID(this.getDatatypeValidator("ID")).setTokenType(AbstractStringValidator.SPECIAL_TOKEN_IDNCNAME);
        DatatypeValidatorFactoryImpl.castIDREF(this.getDatatypeValidator("IDREF")).setTokenType(AbstractStringValidator.SPECIAL_TOKEN_IDREFNCNAME);
        // set the NCName validator into QName validator
        QNameDatatypeValidator.setNCNameValidator(this.getDatatypeValidator("NCName"));

        this.fRegistryExpanded = 2;
      } catch (ex) {
        if (!(ex instanceof JavaThrowable && ex.isA("InvalidDatatypeFacetException"))) throw ex;
        // ex.printStackTrace(): not modeled
      }
    }
  }

  /** ((IDDatatypeValidator)dv): a null stays null, so the call on it is the NullPointerException */
  private static castID(dv: DatatypeValidator | null): IDDatatypeValidator {
    if (dv === null) npe("getDatatypeValidator(\"ID\")");
    if (!(dv instanceof IDDatatypeValidator)) throw new JavaThrowable("ClassCastException", "IDDatatypeValidator");
    return dv;
  }

  /** ((IDREFDatatypeValidator)dv) */
  private static castIDREF(dv: DatatypeValidator | null): IDREFDatatypeValidator {
    if (dv === null) npe("getDatatypeValidator(\"IDREF\")");
    if (!(dv instanceof IDREFDatatypeValidator)) throw new JavaThrowable("ClassCastException", "IDREFDatatypeValidator");
    return dv;
  }

  /**
   * An optimization option that we should write in the future is to separate the static list of
   * Datatype Validators from the dynamic part where anonymous, and user derived datatype are kept, then
   * when we resetRegistry only the dynamic part of the registry should be cleared. So we don't end up
   * clearing the static part of the table over and over every time that we do a parse cycle.
   */
  resetRegistry(): void {
    this.fRegistry.clear();
    this.fSchemaValidation = 0;
  }

  /** createDatatypeValidator(String, DatatypeValidator, Hashtable, boolean) */
  createDatatypeValidator_SOOZ(typeName: string | null, base: DatatypeValidator | null, facets: Facets | null, list: boolean): DatatypeValidator | null {
    if (base === null) {
      return null;
    }
    const simpleType = this.createSchemaValidator(typeName, base, facets, list);
    this.registerUserDefinedValidator(typeName, simpleType);
    return simpleType;
  }

  /** createDatatypeValidator(String, Vector): the union constructor; never run */
  createDatatypeValidator_SO(_typeName: string | null, _validators: DatatypeValidator[] | null): DatatypeValidator | null {
    return notModeled("DatatypeValidatorFactoryImpl.createDatatypeValidator(String, Vector)");
  }

  /** Searches different datatype registries depending on validation mode (schema or dtd) */
  getDatatypeValidator(type: string | null): DatatypeValidator | null {
    let simpleType: DatatypeValidator | null = null;
    if (type === null) {
      return null;
    }
    simpleType = this.fDTDDatatypeRegistry.get(type);
    if (simpleType === null && this.fSchemaValidation === 1) {
      simpleType = this.fSchemaDatatypeRegistry.get(type);
      if (simpleType === null) {
        return this.fRegistry.get(type);
      }
    }

    return simpleType;
  }

  private createSchemaDatatypeValidator(typeName: string | null, base: DatatypeValidator | null, facets: Facets | null, list: boolean): DatatypeValidator | null {
    const primitive = this.createSchemaValidator(typeName, base, facets, list);
    this.registerSchemaValidator(typeName, primitive);
    return primitive;
  }

  private createDTDDatatypeValidator(typeName: string | null, base: DatatypeValidator | null, facets: Facets | null, list: boolean): DatatypeValidator | null {
    const primitive = this.createSchemaValidator(typeName, base, facets, list);
    this.registerDTDValidator(typeName, primitive);
    return primitive;
  }

  private createSchemaValidator(_typeName: string | null, base: DatatypeValidator | null, facets: Facets | null, list: boolean): DatatypeValidator | null {
    let simpleType: DatatypeValidator | null = null;
    if (list) {
      simpleType = new ListDatatypeValidator(base, facets, list);
    } else {
      if (facets === null) npe("facets.get(whiteSpace)");
      const value = facets.get(SchemaSymbols.ELT_WHITESPACE) === null ? null : castString(facets.get(SchemaSymbols.ELT_WHITESPACE));
      // for all datatypes other than string, we don't pass WHITESPACE Facet
      // its value is always 'collapse' and cannot be reset by user

      if (value !== null && !(base instanceof StringDatatypeValidator)) {
        if (value !== SchemaSymbols.ATT_COLLAPSE) throw new InvalidDatatypeFacetException("whiteSpace value '" + value + "' for this type must be 'collapse'.");
        facets.remove(SchemaSymbols.ELT_WHITESPACE);
      }

      // base.getClass(): a null base is the NullPointerException
      if (base === null) npe("base.getClass()");
      const validatorConstructor = VALIDATOR_CONSTRUCTORS.get(base.constructor);
      if (validatorConstructor === undefined) {
        // NoSuchMethodException (printed, simpleType stays null) for a class without the constructor; every
        // Java DatatypeValidator class has it, so this is a class the translation does not know
        throw new XercesNotModeled("DatatypeValidatorFactoryImpl.createSchemaValidator: no validator constructor for " + base.constructor.name);
      }
      const validatorArgs: unknown[] = [base, facets, false];
      simpleType = DatatypeValidatorFactoryImpl.createDatatypeValidator_OO(validatorConstructor, validatorArgs) as DatatypeValidator | null;
    }
    return simpleType;
  }

  private registerUserDefinedValidator(typeName: string | null, simpleType: DatatypeValidator | null): void {
    if (simpleType !== null) {
      this.fRegistry.put(typeName ?? npe("Hashtable.put(null, value)"), simpleType);
    }
  }

  private registerSchemaValidator(typeName: string | null, simpleType: DatatypeValidator | null): void {
    if (simpleType !== null) {
      this.fSchemaDatatypeRegistry.put(typeName ?? npe("Hashtable.put(null, value)"), simpleType);
    }
  }

  private registerDTDValidator(typeName: string | null, simpleType: DatatypeValidator | null): void {
    if (simpleType !== null) {
      this.fDTDDatatypeRegistry.put(typeName ?? npe("Hashtable.put(null, value)"), simpleType);
    }
  }

  /** createDatatypeValidator(Constructor, Object[]): validatorConstructor.newInstance(arguments) */
  private static createDatatypeValidator_OO(validatorConstructor: ValidatorConstructor, args: unknown[]): unknown {
    let validator: unknown = null;
    try {
      validator = validatorConstructor(args[0] as DatatypeValidator | null, args[1] as Facets | null, args[2] as boolean);
    } catch (e) {
      // InvocationTargetException: the constructor threw
      if (!(e instanceof JavaThrowable)) throw e;
      if (DatatypeValidatorFactoryImpl.fDebug) {
        // prints the original error message and its stack trace
      } else {
        throw new InvalidDatatypeFacetException(e.javaMessage);
      }
    }

    return validator;
  }
}
