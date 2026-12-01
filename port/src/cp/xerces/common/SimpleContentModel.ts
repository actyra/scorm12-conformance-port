/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/SimpleContentModel.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The content model for a, a?, a*, a+, a|b and a,b. Translated: the four-argument constructor,
 * validateContent, setSubstitutionGroupComparator and getContentLeafNameTypeVector.
 * Left out (never run on the corpus): the three-argument constructor, whatCanGoHere and
 * checkUniqueParticleAttribution. validateContentSpecial is translated in full (the Meta-data corpus
 * runs it with a SubstitutionGroupComparator; the Content Package corpus never did).
 */
import { QName } from "../CharDataChunk.ts";
import { VAL_CST } from "../ImplementationMessagesData.ts";
import { npe, throwJava } from "../java.ts";
import type { SubstitutionGroupComparator } from "../schema/SubstitutionGroupComparator.ts";
import { XMLContentSpec } from "../XMLContentSpec.ts";
import { CMException } from "./CMException.ts";
import type { ContentLeafNameTypeVector } from "./ContentLeafNameTypeVector.ts";
import type { XMLContentModel } from "./XMLContentModel.ts";

/** children[i] with Java's bounds and null checks */
function child(children: readonly QName[], i: number): QName {
  if (i < 0 || i >= children.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  return children[i] ?? npe("SimpleContentModel: children[" + i + "]");
}

export class SimpleContentModel implements XMLContentModel {
  /** The first child of the operation. */
  private fFirstChild: QName = new QName();
  /** The second child, when the operation is a choice or a sequence. */
  private fSecondChild: QName = new QName();
  /** One of the XMLContentSpec.CONTENTSPECNODE_* values. */
  private fOp: number;
  /** Boolean to allow DTDs to validate even with namespace support. */
  private fDTD: boolean;
  /* this is the SubstitutionGroupComparator object */
  private comparator: SubstitutionGroupComparator | null = null;

  constructor(firstChild: QName, secondChild: QName | null, cmOp: number, dtd: boolean) {
    //
    //  Store away the children and operation. This is all we need to
    //  do the content model check.
    //
    //  The operation is one of the ContentSpecNode.NODE_XXX values!
    //
    this.fFirstChild.setQName(firstChild);
    if (secondChild !== null) {
      this.fSecondChild.setQName(secondChild);
    } else {
      this.fSecondChild.clear();
    }
    this.fOp = cmOp;
    this.fDTD = dtd;
  }

  validateContent(children: readonly QName[], offset: number, length: number): number {
    //
    //  According to the type of operation, we do the correct type of
    //  content check.
    //
    switch (this.fOp) {
      case XMLContentSpec.CONTENTSPECNODE_LEAF:
        // If there is not a child, then report an error at index 0
        if (length === 0) return 0;

        // If the 0th child is not the right kind, report an error at 0
        if (this.fDTD) {
          if (child(children, offset).rawname !== this.fFirstChild.rawname) {
            return 0;
          }
        } else {
          if (child(children, offset).uri !== this.fFirstChild.uri || child(children, offset).localpart !== this.fFirstChild.localpart) return 0;
        }

        // If more than one child, report an error at index 1
        if (length > 1) return 1;
        break;

      case XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE:
        //
        //  If there is one child, make sure its the right type. If not,
        //  then its an error at index 0.
        //
        if (length === 1) {
          if (this.fDTD) {
            if (child(children, offset).rawname !== this.fFirstChild.rawname) {
              return 0;
            }
          } else {
            if (child(children, offset).uri !== this.fFirstChild.uri || child(children, offset).localpart !== this.fFirstChild.localpart) return 0;
          }
        }

        //
        //  If the child count is greater than one, then obviously
        //  bad, so report an error at index 1.
        //
        if (length > 1) return 1;
        break;

      case XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE:
        //
        //  If the child count is zero, that's fine. If its more than
        //  zero, then make sure that all children are of the element
        //  type that we stored. If not, report the index of the first
        //  failed one.
        //
        if (length > 0) {
          if (this.fDTD) {
            for (let index = 0; index < length; index++) {
              if (child(children, offset + index).rawname !== this.fFirstChild.rawname) {
                return index;
              }
            }
          } else {
            for (let index = 0; index < length; index++) {
              if (child(children, offset + index).uri !== this.fFirstChild.uri || child(children, offset + index).localpart !== this.fFirstChild.localpart) return index;
            }
          }
        }
        break;

      case XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE:
        //
        //  If the child count is zero, that's an error so report
        //  an error at index 0.
        //
        if (length === 0) return 0;

        //
        //  Otherwise we have to check them all to make sure that they
        //  are of the correct child type. If not, then report the index
        //  of the first one that is not.
        //
        if (this.fDTD) {
          for (let index = 0; index < length; index++) {
            if (child(children, offset + index).rawname !== this.fFirstChild.rawname) {
              return index;
            }
          }
        } else {
          for (let index = 0; index < length; index++) {
            if (child(children, offset + index).uri !== this.fFirstChild.uri || child(children, offset + index).localpart !== this.fFirstChild.localpart) return index;
          }
        }
        break;

      case XMLContentSpec.CONTENTSPECNODE_CHOICE:
        //
        //  There must be one and only one child, so if the element count
        //  is zero, return an error at index 0.
        //
        if (length === 0) return 0;

        // If the zeroth element isn't one of our choices, error at 0
        if (this.fDTD) {
          if (child(children, offset).rawname !== this.fFirstChild.rawname && child(children, offset).rawname !== this.fSecondChild.rawname) {
            return 0;
          }
        } else {
          if (
            (child(children, offset).uri !== this.fFirstChild.uri || child(children, offset).localpart !== this.fFirstChild.localpart) &&
            (child(children, offset).uri !== this.fSecondChild.uri || child(children, offset).localpart !== this.fSecondChild.localpart)
          )
            return 0;
        }

        // If there is more than one element, then an error at 1
        if (length > 1) return 1;
        break;

      case XMLContentSpec.CONTENTSPECNODE_SEQ:
        //
        //  There must be two children and they must be the two values
        //  we stored, in the stored order.
        //
        if (length === 2) {
          if (this.fDTD) {
            if (child(children, offset).rawname !== this.fFirstChild.rawname) {
              return 0;
            }
            if (child(children, offset + 1).rawname !== this.fSecondChild.rawname) {
              return 1;
            }
          } else {
            if (child(children, offset).uri !== this.fFirstChild.uri || child(children, offset).localpart !== this.fFirstChild.localpart) return 0;

            if (child(children, offset + 1).uri !== this.fSecondChild.uri || child(children, offset + 1).localpart !== this.fSecondChild.localpart) return 1;
          }
        } else {
          if (length > 2) {
            return 2;
          }

          return length;
        }

        break;

      default:
        throw new CMException(VAL_CST);
    }

    // We survived, so return success status
    return -1;
  }

  validateContentSpecial(children: readonly QName[], offset: number, length: number): number {
    if (this.comparator === null) {
      return this.validateContent(children, offset, length);
    }
    const comparator = this.comparator;
    /** children[i] is not the stored child by (uri, localpart) */
    const differs = (c: QName, stored: QName): boolean => c.uri !== stored.uri || c.localpart !== stored.localpart;
    //
    //  According to the type of operation, we do the correct type of
    //  content check.
    //
    switch (this.fOp) {
      case XMLContentSpec.CONTENTSPECNODE_LEAF:
        // If there is not a child, then report an error at index 0
        if (length === 0) return 0;

        // If the 0th child is not the right kind, report an error at 0
        if (differs(child(children, offset), this.fFirstChild))
          if (!comparator.isEquivalentTo(child(children, offset), this.fFirstChild)) return 0;

        // If more than one child, report an error at index 1
        if (length > 1) return 1;
        break;

      case XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE:
        //
        //  If there is one child, make sure its the right type. If not,
        //  then its an error at index 0.
        //
        if (length === 1 && differs(child(children, offset), this.fFirstChild))
          if (!comparator.isEquivalentTo(child(children, offset), this.fFirstChild)) return 0;

        //
        //  If the child count is greater than one, then obviously
        //  bad, so report an error at index 1.
        //
        if (length > 1) return 1;
        break;

      case XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE:
        //
        //  If the child count is zero, that's fine. If its more than
        //  zero, then make sure that all children are of the element
        //  type that we stored. If not, report the index of the first
        //  failed one.
        //
        if (length > 0) {
          for (let index = 0; index < length; index++) {
            if (differs(child(children, offset + index), this.fFirstChild))
              if (!comparator.isEquivalentTo(child(children, offset + index), this.fFirstChild)) return index;
          }
        }
        break;

      case XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE:
        //
        //  If the child count is zero, that's an error so report
        //  an error at index 0.
        //
        if (length === 0) return 0;

        //
        //  Otherwise we have to check them all to make sure that they
        //  are of the correct child type. If not, then report the index
        //  of the first one that is not.
        //
        for (let index = 0; index < length; index++) {
          if (differs(child(children, offset + index), this.fFirstChild))
            if (!comparator.isEquivalentTo(child(children, offset + index), this.fFirstChild)) return index;
        }
        break;

      case XMLContentSpec.CONTENTSPECNODE_CHOICE:
        //
        //  There must be one and only one child, so if the element count
        //  is zero, return an error at index 0.
        //
        if (length === 0) return 0;

        // If the zeroth element isn't one of our choices, error at 0
        if (differs(child(children, offset), this.fFirstChild) && differs(child(children, offset), this.fSecondChild))
          if (!comparator.isEquivalentTo(child(children, offset), this.fFirstChild) && !comparator.isEquivalentTo(child(children, offset), this.fSecondChild))
            return 0;

        // If there is more than one element, then an error at 1
        if (length > 1) return 1;
        break;

      case XMLContentSpec.CONTENTSPECNODE_SEQ:
        //
        //  There must be two children and they must be the two values
        //  we stored, in the stored order.
        //
        if (length === 2) {
          if (differs(child(children, offset), this.fFirstChild))
            if (!comparator.isEquivalentTo(child(children, offset), this.fFirstChild)) return 0;

          if (differs(child(children, offset + 1), this.fSecondChild))
            if (!comparator.isEquivalentTo(child(children, offset + 1), this.fSecondChild)) return 1;
        } else {
          if (length > 2) {
            return 2;
          }

          return length;
        }

        break;

      default:
        throw new CMException(VAL_CST);
    }

    // We survived, so return success status
    return -1;
  }

  setSubstitutionGroupComparator(comparator: SubstitutionGroupComparator | null): void {
    this.comparator = comparator;
  }

  getContentLeafNameTypeVector(): ContentLeafNameTypeVector | null {
    return null;
  }
}
