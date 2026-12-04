/**
 * Translated from Apache Xerces-J 1.4.4 (src/org/apache/xerces/validators/common/DFAContentModel.java), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 * The regular-expression-to-DFA content model. Translated: the four-argument constructor,
 * validateContent, isEqual, validateContentSpecial, isFinalState, oneTransition,
 * setSubstitutionGroupComparator, getContentLeafNameTypeVector, buildDFA, calcFollowList,
 * makeDefStateList and postTreeBuildInit.
 * Left out (never run on the corpus): the two-argument constructor, whatCanGoHere,
 * checkUniqueParticleAttribution and the debugging dumpTree. The static build-time counter
 * (DFAContentModel.time, System.currentTimeMillis) is debugging output only and is left out.
 *
 * buildDFA's java.util.Hashtable of states is keyed by CMStateSet, whose equals/hashCode compare the
 * bits. It is only probed (get/put), never enumerated, so it is a Map keyed by CMStateSet.stateKey(),
 * which finds the same entries.
 */
import { QName } from "../CharDataChunk.ts";
import { VAL_NIICM } from "../ImplementationMessagesData.ts";
import { npe, throwJava } from "../java.ts";
import type { SubstitutionGroupComparator } from "../schema/SubstitutionGroupComparator.ts";
import { XMLContentSpec } from "../XMLContentSpec.ts";
import { CMAny } from "./CMAny.ts";
import { CMBinOp } from "./CMBinOp.ts";
import { CMException } from "./CMException.ts";
import { CMLeaf } from "./CMLeaf.ts";
import type { CMNode } from "./CMNode.ts";
import { CMStateSet } from "./CMStateSet.ts";
import { CMUniOp } from "./CMUniOp.ts";
import { ContentLeafNameTypeVector } from "./ContentLeafNameTypeVector.ts";
import type { XMLContentModel } from "./XMLContentModel.ts";

/** Epsilon string. */
const EPSILON = -2;
/** End-of-content string. */
const EOC = -3;

/** children[i] with Java's bounds and null checks */
function child(children: readonly QName[], i: number): QName {
  if (i < 0 || i >= children.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
  return children[i] ?? npe("DFAContentModel: children[" + i + "]");
}

export class DFAContentModel implements XMLContentModel {
  /* this is the SubstitutionGroupComparator object */
  private comparator: SubstitutionGroupComparator | null = null;

  /** Map of unique input symbol elements to indices into each state's transition table entry. */
  private fElemMap: QName[] | null = null;

  /** Whether the element map entry is a leaf or one of the ANY types. */
  private fElemMapType: Int32Array | null = null;

  /** The element map size. */
  private fElemMapSize = 0;

  /** Boolean to allow DTDs to validate even with namespace support. */
  private fDTD = false;

  /* Used to indicated mixed model */
  private fMixed = false;

  /** The string index for the 'end of content' node. */
  private fEOCIndex = 0;

  /** The NFA position of the special EOC (end of content) node. */
  private fEOCPos = 0;

  /** The string index for the 'epsilon' node. */
  private fEpsilonIndex = 0;

  /** One flag per DFA state: whether it is a final state. */
  private fFinalStateFlags: boolean[] | null = null;

  /** The follow positions of each NFA position; only used while building the DFA. */
  private fFollowList: CMStateSet[] | null = null;

  /** The head node of the intermediate representation; only non-null while building the DFA. */
  private fHeadNode: CMNode | null = null;

  /** The count of leaf nodes. */
  private fLeafCount = 0;

  /** The non-epsilon leaf nodes; only used while building the DFA. */
  private fLeafList: (CMLeaf | null)[] | null = null;

  /** Array mapping ANY types to the leaf list. */
  private fLeafListType: Int32Array | null = null;

  private fLeafNameTypeVector: ContentLeafNameTypeVector | null = null;

  /** The transition table: [state][element map index] -> next state, -1 for none. */
  private fTransTable: (Int32Array | null)[] | null = null;

  /** The number of valid entries in the transition table and fFinalStateFlags. */
  private fTransTableSize = 0;

  /** True when no content at all is valid. */
  private fEmptyContentIsValid = false;

  /** Temporary qualified name. */
  private fQName: QName = new QName();

  /** throws CMException */
  constructor(syntaxTree: CMNode, leafCount: number, dtd: boolean, mixed: boolean) {
    // Store away our index and pools in members
    this.fLeafCount = leafCount;

    this.fEpsilonIndex = EPSILON;
    this.fEOCIndex = EOC;

    this.fDTD = dtd;
    this.fMixed = mixed;

    //
    //  Ok, so lets grind through the building of the DFA. This method
    //  handles the high level logic of the algorithm, but it uses a
    //  number of helper classes to do its thing.
    //
    this.buildDFA(syntaxTree);
  }

  private transTable(): (Int32Array | null)[] {
    return this.fTransTable ?? npe("DFAContentModel.fTransTable");
  }

  private transRow(state: number): Int32Array {
    const t = this.transTable();
    if (state < 0 || state >= t.length) throwJava("ArrayIndexOutOfBoundsException", String(state));
    return t[state] ?? npe("DFAContentModel.fTransTable[" + state + "]");
  }

  private finalFlag(state: number): boolean {
    const f = this.fFinalStateFlags ?? npe("DFAContentModel.fFinalStateFlags");
    if (state < 0 || state >= f.length) throwJava("ArrayIndexOutOfBoundsException", String(state));
    return f[state]!;
  }

  private elemMap(i: number): QName {
    const m = this.fElemMap ?? npe("DFAContentModel.fElemMap");
    return m[i] ?? npe("DFAContentModel.fElemMap[" + i + "]");
  }

  private elemMapType(i: number): number {
    return (this.fElemMapType ?? npe("DFAContentModel.fElemMapType"))[i]!;
  }

  /** throws CMException */
  validateContent(children: readonly QName[], offset: number, length: number): number {
    //
    // A DFA content model must *always* have at least 1 child
    // so a failure is given if no children present.
    //
    // Defect 782: This is an incorrect statement because a DFA
    // content model is also used for constructions such as:
    //
    //     (Optional*,NotRequired?)
    //
    // where a perfectly valid content would be NO CHILDREN.
    // Therefore, if there are no children, we must check to
    // see if the CMNODE_EOC marker is a valid start state! -Ac
    //
    if (length === 0) {
      return this.fEmptyContentIsValid ? -1 : 0;
    } // if child count == 0

    //
    //  Lets loop through the children in the array and move our way
    //  through the states. Note that we use the fElemMap array to map
    //  an element index to a state index.
    //
    let curState = 0;
    let nextState = 0;
    for (let childIndex = 0; childIndex < length; childIndex++) {
      // Get the current element index out
      const curElem = child(children, offset + childIndex);

      // If this is text in a Schema mixed content model, skip it.
      if (this.fMixed && curElem.localpart === -1) {
        continue;
      }

      // Look up this child in our element map
      let elemIndex = 0;
      for (; elemIndex < this.fElemMapSize; elemIndex++) {
        if (this.fDTD) {
          if (this.elemMap(elemIndex).rawname === curElem.rawname) {
            nextState = this.transRow(curState)[elemIndex]!;
            if (nextState !== -1) break;
          }
        } else {
          const type = this.elemMapType(elemIndex) & 0x0f;
          if (type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
            if (this.elemMap(elemIndex).uri === curElem.uri && this.elemMap(elemIndex).localpart === curElem.localpart) {
              nextState = this.transRow(curState)[elemIndex]!;
              if (nextState !== -1) break;
            }
          } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY) {
            nextState = this.transRow(curState)[elemIndex]!;
            if (nextState !== -1) break;
          } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_NS) {
            if (curElem.uri === this.elemMap(elemIndex).uri) {
              nextState = this.transRow(curState)[elemIndex]!;
              if (nextState !== -1) break;
            }
          } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER) {
            if (this.elemMap(elemIndex).uri !== curElem.uri) {
              nextState = this.transRow(curState)[elemIndex]!;
              if (nextState !== -1) break;
            }
          }
        }
      }

      // If "nextState" is -1, we found a match, but the transition is invalid
      if (nextState === -1) {
        return childIndex;
      }

      // If we didn't find it, then obviously not valid
      if (elemIndex === this.fElemMapSize) {
        return childIndex;
      }

      curState = nextState;
      nextState = 0;
    }

    //
    //  We transitioned all the way through the input list. However, that
    //  does not mean that we ended in a final state. So check whether
    //  our ending state is a final state.
    //
    if (!this.finalFlag(curState)) return length;

    // success!
    return -1;
  }

  private isEqual(name1: QName, name2: QName): boolean {
    return name1.localpart === name2.localpart && name1.uri === name2.uri;
  }

  validateContentSpecial(children: readonly QName[], offset: number, length: number): number {
    if (this.comparator === null) {
      return this.validateContent(children, offset, length);
    }
    const comparator = this.comparator;

    if (length === 0) {
      return this.fEmptyContentIsValid ? -1 : 0;
    } // if child count == 0

    //
    //  Lets loop through the children in the array and move our way
    //  through the states. Note that we use the fElemMap array to map
    //  an element index to a state index.
    //
    let curState = 0;
    let nextState = 0;
    for (let childIndex = 0; childIndex < length; childIndex++) {
      // Get the current element index out
      const curElem = child(children, offset + childIndex);

      // Look up this child in our element map
      let elemIndex = 0;
      for (; elemIndex < this.fElemMapSize; elemIndex++) {
        const type = this.elemMapType(elemIndex) & 0x0f;
        if (type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
          if (comparator.isEquivalentTo(curElem, this.elemMap(elemIndex))) {
            nextState = this.transRow(curState)[elemIndex]!;
            if (nextState !== -1) break;
          }
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY) {
          nextState = this.transRow(curState)[elemIndex]!;
          if (nextState !== -1) break;
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_NS) {
          if (curElem.uri === this.elemMap(elemIndex).uri) {
            nextState = this.transRow(curState)[elemIndex]!;
            if (nextState !== -1) break;
          }
        } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER) {
          if (this.elemMap(elemIndex).uri !== curElem.uri) {
            nextState = this.transRow(curState)[elemIndex]!;
            if (nextState !== -1) break;
          }
        }
      }

      // If "nextState" is -1, we found a match, but the transition is invalid
      if (nextState === -1) {
        return childIndex;
      }

      // If we didn't find it, then obviously not valid
      if (elemIndex === this.fElemMapSize) {
        return childIndex;
      }

      curState = nextState;
      nextState = 0;
    }

    //
    //  We transitioned all the way through the input list. However, that
    //  does not mean that we ended in a final state. So check whether
    //  our ending state is a final state.
    //
    if (!this.finalFlag(curState)) return length;

    // success!
    return -1;
  }

  /** check whether the given state is one of the final states */
  isFinalState(state: number): boolean {
    if (state < 0) return false;
    return this.finalFlag(state);
  }

  /**
   * one transition only: -1 if not valid (and stateStack[curPos] becomes -1), otherwise the index of
   * the matching leaf (and stateStack[curPos] becomes the next state)
   */
  oneTransition(curElem: QName, stateStack: Int32Array | number[], curPos: number): number {
    if (curPos < 0 || curPos >= stateStack.length) throwJava("ArrayIndexOutOfBoundsException", String(curPos));
    const curState = stateStack[curPos]!;

    // if it's an illegal state, just return -1
    if (curState < 0) {
      return -1;
    }

    let nextState = 0;
    let elemIndex = 0;

    for (; elemIndex < this.fElemMapSize; elemIndex++) {
      const type = this.elemMapType(elemIndex) & 0x0f;
      if (type === XMLContentSpec.CONTENTSPECNODE_LEAF) {
        if (this.isEqual(curElem, this.elemMap(elemIndex))) {
          nextState = this.transRow(curState)[elemIndex]!;
          if (nextState !== -1) break;
        }
      } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY) {
        nextState = this.transRow(curState)[elemIndex]!;
        if (nextState !== -1) break;
      } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_NS) {
        if (curElem.uri === this.elemMap(elemIndex).uri) {
          nextState = this.transRow(curState)[elemIndex]!;
          if (nextState !== -1) break;
        }
      } else if (type === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER) {
        if (this.elemMap(elemIndex).uri !== curElem.uri) {
          nextState = this.transRow(curState)[elemIndex]!;
          if (nextState !== -1) break;
        }
      }
    }

    // if we can't find a match, try substitutionGroup
    if (elemIndex === this.fElemMapSize && this.comparator !== null) {
      for (elemIndex = 0; elemIndex < this.fElemMapSize; elemIndex++) {
        if (this.elemMapType(elemIndex) === XMLContentSpec.CONTENTSPECNODE_LEAF) {
          if (this.comparator.isEquivalentTo(curElem, this.elemMap(elemIndex))) {
            nextState = this.transRow(curState)[elemIndex]!;
            if (nextState !== -1) break;
          }
        }
      }
    }

    // if we still can't find a match, set the state to -1 (error)
    // and return -1
    if (elemIndex === this.fElemMapSize) {
      stateStack[curPos] = -1;
      return -1;
    }

    stateStack[curPos] = nextState;
    return elemIndex;
  }

  setSubstitutionGroupComparator(comparator: SubstitutionGroupComparator | null): void {
    this.comparator = comparator;
  }

  getContentLeafNameTypeVector(): ContentLeafNameTypeVector | null {
    return this.fLeafNameTypeVector;
  }

  /**
   * Builds the internal DFA transition table from the given syntax tree. throws CMException
   */
  private buildDFA(syntaxTree: CMNode): void {
    //
    //  The first step we need to take is to rewrite the content model
    //  using our CMNode objects, and in the process get rid of any
    //  repetition short cuts, converting them into '*' style repetitions
    //  or getting rid of repetitions altogether.
    //
    //  Use following rules (MODIFIED Jan, 2001).
    //    nullable(x+) := nullable(x), first(x+) := first(x),  last(x+) := last(x)
    //    nullable(x?) := true, first(x?) := first(x),  last(x?) := last(x)
    //
    //  The same computation of follow as x* is applied to x+
    //
    this.fQName.setValues(-1, this.fEOCIndex, this.fEOCIndex);
    const nodeEOC = new CMLeaf(this.fQName);
    this.fHeadNode = new CMBinOp(XMLContentSpec.CONTENTSPECNODE_SEQ, syntaxTree, nodeEOC);

    //
    //  And handle specially the EOC node, which also must be numbered
    //  and counted as a non-epsilon leaf node. It could not be handled
    //  in the above tree build because it was created before all that
    //  started. We save the EOC position since its used during the DFA
    //  building loop.
    //
    this.fEOCPos = this.fLeafCount;
    nodeEOC.setPosition(this.fLeafCount++);

    //
    //  Ok, so now we have to iterate the new tree and do a little more
    //  work now that we know the leaf count. One thing we need to do is
    //  to calculate the first and last position sets of each node. This
    //  is cached away in each of the nodes.
    //
    //  Along the way we also set the leaf count in each node as the
    //  maximum state count. They must know this in order to create their
    //  first/last pos sets.
    //
    //  We also need to build an array of references to the non-epsilon
    //  leaf nodes. Since we iterate it in the same way as before, this
    //  will put them in the array according to their position values.
    //
    this.fLeafList = new Array<CMLeaf | null>(this.fLeafCount).fill(null);
    this.fLeafListType = new Int32Array(this.fLeafCount);
    this.postTreeBuildInit(this.fHeadNode, 0);

    //
    //  And, moving onward... We now need to build the follow position
    //  sets for all the nodes. So we allocate an array of state sets,
    //  one for each leaf node (i.e. each DFA position.)
    //
    this.fFollowList = new Array<CMStateSet>(this.fLeafCount);
    for (let index = 0; index < this.fLeafCount; index++) this.fFollowList[index] = new CMStateSet(this.fLeafCount);
    this.calcFollowList(this.fHeadNode);

    //
    //  And finally the big push... Now we build the DFA using all the
    //  states and the tree we've built up. First we set up the various
    //  data structures we are going to use while we do this.
    //
    //  First of all we need an array of unique element names in our
    //  content model. For each transition table entry, we need a set of
    //  contiguous indices to represent the transitions for a particular
    //  input element. So we need to a zero based range of indexes that
    //  map to element types. This element map provides that mapping.
    //
    const fLeafList = this.fLeafList;
    const fLeafListType = this.fLeafListType;
    const leafAt = (i: number): CMLeaf => fLeafList[i] ?? npe("DFAContentModel.fLeafList[" + i + "]");
    this.fElemMap = new Array<QName>(this.fLeafCount);
    this.fElemMapType = new Int32Array(this.fLeafCount);
    const fElemMap = this.fElemMap;
    const fElemMapType = this.fElemMapType;
    this.fElemMapSize = 0;
    for (let outIndex = 0; outIndex < this.fLeafCount; outIndex++) {
      fElemMap[outIndex] = new QName();

      if ((fLeafListType[outIndex]! & 0x0f) !== 0) {
        if (this.fLeafNameTypeVector === null) {
          this.fLeafNameTypeVector = new ContentLeafNameTypeVector();
        }
      }

      // Get the current leaf's element index
      const element = leafAt(outIndex).getElement();

      // See if the current leaf node's element index is in the list
      let inIndex = 0;
      for (; inIndex < this.fElemMapSize; inIndex++) {
        if (this.fDTD) {
          if (fElemMap[inIndex]!.rawname === element.rawname) {
            break;
          }
        } else {
          if (fElemMapType[inIndex] === fLeafListType[outIndex] && fElemMap[inIndex]!.uri === element.uri && fElemMap[inIndex]!.localpart === element.localpart) break;
        }
      }

      // If it was not in the list, then add it, if not the EOC node
      if (inIndex === this.fElemMapSize) {
        fElemMap[this.fElemMapSize]!.setQName(element);
        fElemMapType[this.fElemMapSize] = fLeafListType[outIndex]!;
        this.fElemMapSize++;
      }
    }
    // set up the fLeafNameTypeVector object if there is one.
    if (this.fLeafNameTypeVector !== null) {
      this.fLeafNameTypeVector.setValues(fElemMap, fElemMapType, this.fElemMapSize);
    }

    /***
     * Optimization(Jan, 2001); We sort fLeafList according to
     * elemIndex which is *uniquely* associated to each leaf.
     * We are *assuming* that each element appears in at least one leaf.
     **/

    const fLeafSorter = new Int32Array(this.fLeafCount + this.fElemMapSize);
    let fSortCount = 0;

    for (let elemIndex = 0; elemIndex < this.fElemMapSize; elemIndex++) {
      for (let leafIndex = 0; leafIndex < this.fLeafCount; leafIndex++) {
        const leaf = leafAt(leafIndex).getElement();
        const element = fElemMap[elemIndex]!;
        if (this.fDTD) {
          if (leaf.rawname === element.rawname) {
            fLeafSorter[fSortCount++] = leafIndex;
          }
        } else if (fElemMapType[elemIndex] === fLeafListType[leafIndex] && leaf.uri === element.uri && leaf.localpart === element.localpart) {
          fLeafSorter[fSortCount++] = leafIndex;
        }
      }
      fLeafSorter[fSortCount++] = -1;
    }

    /* Optimization(Jan, 2001) */

    //
    //  Next lets create some arrays, some that that hold transient
    //  information during the DFA build and some that are permament.
    //  These are kind of sticky since we cannot know how big they will
    //  get, but we don't want to use any Java collections because of
    //  performance.
    //
    //  Basically they will probably be about fLeafCount*2 on average,
    //  but can be as large as 2^(fLeafCount*2), worst case. So we start
    //  with fLeafCount*4 as a middle ground. This will be very unlikely
    //  to ever have to expand, though it if does, the overhead will be
    //  somewhat ugly.
    //
    let curArraySize = this.fLeafCount * 4;
    let statesToDo = new Array<CMStateSet | null>(curArraySize).fill(null);
    this.fFinalStateFlags = new Array<boolean>(curArraySize).fill(false);
    this.fTransTable = new Array<Int32Array | null>(curArraySize).fill(null);

    //
    //  Ok we start with the initial set as the first pos set of the
    //  head node (which is the seq node that holds the content model
    //  and the EOC node.)
    //
    let setT = this.fHeadNode.firstPos();

    //
    //  Init our two state flags. Basically the unmarked state counter
    //  is always chasing the current state counter. When it catches up,
    //  that means we made a pass through that did not add any new states
    //  to the lists, at which time we are done.
    //
    let unmarkedState = 0;
    let curState = 0;

    //
    //  Init the first transition table entry, and put the initial state
    //  into the states to do list, then bump the current state.
    //
    this.fTransTable[curState] = this.makeDefStateList();
    statesToDo[curState] = setT;
    curState++;

    /* Optimization(Jan, 2001); This is faster for
     * a large content model such as, "(t001+|t002+|.... |t500+)".
     */
    const stateTable = new Map<string, number>();
    /* Optimization(Jan, 2001) */

    const fFollowList = this.fFollowList;

    //
    //  Ok, almost done with the algorithm... We now enter the
    //  loop where we go until the states done counter catches up with
    //  the states to do counter.
    //
    while (unmarkedState < curState) {
      //
      //  Get the first unmarked state out of the list of states to do.
      //  And get the associated transition table entry.
      //
      setT = statesToDo[unmarkedState] ?? npe("DFAContentModel.statesToDo[" + unmarkedState + "]");
      const transEntry = this.fTransTable[unmarkedState] ?? npe("DFAContentModel.fTransTable[" + unmarkedState + "]");

      // Mark this one final if it contains the EOC state
      this.fFinalStateFlags[unmarkedState] = setT.getBit(this.fEOCPos);

      // Bump up the unmarked state count, marking this state done
      unmarkedState++;

      // Loop through each possible input symbol in the element map
      let newSet: CMStateSet | null = null;
      /* Optimization(Jan, 2001) */
      let sorterIndex = 0;
      /* Optimization(Jan, 2001) */
      for (let elemIndex = 0; elemIndex < this.fElemMapSize; elemIndex++) {
        //
        //  Build up a set of states which is the union of all of
        //  the follow sets of DFA positions that are in the current
        //  state. If we gave away the new set last time through then
        //  create a new one. Otherwise, zero out the existing one.
        //
        if (newSet === null) newSet = new CMStateSet(this.fLeafCount);
        else newSet.zeroBits();

        /* Optimization(Jan, 2001) */
        let leafIndex = fLeafSorter[sorterIndex++]!;

        while (leafIndex !== -1) {
          // If this leaf index (DFA position) is in the current set...
          if (setT.getBit(leafIndex)) {
            //
            //  If this leaf is the current input symbol, then we
            //  want to add its follow list to the set of states to
            //  transition to from the current state.
            //
            newSet.union(fFollowList[leafIndex]!);
          }

          leafIndex = fLeafSorter[sorterIndex++]!;
        }
        /* Optimization(Jan, 2001) */

        //
        //  If this new set is not empty, then see if its in the list
        //  of states to do. If not, then add it.
        //
        if (!newSet.isEmpty()) {
          //
          //  Search the 'states to do' list to see if this new
          //  state set is already in there.
          //

          /* Optimization(Jan, 2001) */
          const stateObj = stateTable.get(newSet.stateKey());
          const stateIndex = stateObj === undefined ? curState : stateObj;
          /* Optimization(Jan, 2001) */

          // If we did not find it, then add it
          if (stateIndex === curState) {
            //
            //  Put this new state into the states to do and init
            //  a new entry at the same index in the transition
            //  table.
            //
            statesToDo[curState] = newSet;
            this.fTransTable[curState] = this.makeDefStateList();

            /* Optimization(Jan, 2001) */
            stateTable.set(newSet.stateKey(), curState);
            /* Optimization(Jan, 2001) */

            // We now have a new state to do so bump the count
            curState++;

            //
            //  Null out the new set to indicate we adopted it.
            //  This will cause the creation of a new set on the
            //  next time around the loop.
            //
            newSet = null;
          }

          //
          //  Now set this state in the transition table's entry
          //  for this element (using its index), with the DFA
          //  state we will move to from the current state when we
          //  see this input element.
          //
          transEntry[elemIndex] = stateIndex;

          // Expand the arrays if we're full
          if (curState === curArraySize) {
            //
            //  Yikes, we overflowed the initial array size, so
            //  we've got to expand all of these arrays. So adjust
            //  up the size by 50% and allocate new arrays.
            //
            const newSize = Math.trunc(curArraySize * 1.5);
            const newToDo = new Array<CMStateSet | null>(newSize).fill(null);
            const newFinalFlags = new Array<boolean>(newSize).fill(false);
            const newTransTable = new Array<Int32Array | null>(newSize).fill(null);

            // Copy over all of the existing content
            for (let expIndex = 0; expIndex < curArraySize; expIndex++) {
              newToDo[expIndex] = statesToDo[expIndex]!;
              newFinalFlags[expIndex] = this.fFinalStateFlags[expIndex]!;
              newTransTable[expIndex] = this.fTransTable[expIndex]!;
            }

            // Store the new array size
            curArraySize = newSize;
            statesToDo = newToDo;
            this.fFinalStateFlags = newFinalFlags;
            this.fTransTable = newTransTable;
          }
        }
      }
    }

    // Check to see if we can set the fEmptyContentIsValid flag.
    this.fEmptyContentIsValid = (this.fHeadNode as CMBinOp).getLeft().isNullable();

    //
    //  And now we can say bye bye to the temp representation since we've
    //  built the DFA.
    //
    this.fHeadNode = null;
    this.fLeafList = null;
    this.fFollowList = null;
  }

  /** Calculates the follow list of the current node. throws CMException */
  private calcFollowList(nodeCur: CMNode): void {
    const fFollowList = this.fFollowList ?? npe("DFAContentModel.fFollowList");
    // Recurse as required
    if (nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_CHOICE) {
      // Recurse only
      this.calcFollowList((nodeCur as CMBinOp).getLeft());
      this.calcFollowList((nodeCur as CMBinOp).getRight());
    } else if (nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_SEQ) {
      // Recurse first
      this.calcFollowList((nodeCur as CMBinOp).getLeft());
      this.calcFollowList((nodeCur as CMBinOp).getRight());

      //
      //  Now handle our level. We use our left child's last pos
      //  set and our right child's first pos set, so go ahead and
      //  get them ahead of time.
      //
      const last = (nodeCur as CMBinOp).getLeft().lastPos();
      const first = (nodeCur as CMBinOp).getRight().firstPos();

      //
      //  Now, for every position which is in our left child's last set
      //  add all of the states in our right child's first set to the
      //  follow set for that position.
      //
      for (let index = 0; index < this.fLeafCount; index++) {
        if (last.getBit(index)) fFollowList[index]!.union(first);
      }
    } else if (nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE || nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE) {
      // Recurse first
      this.calcFollowList((nodeCur as CMUniOp).getChild());

      //
      //  Now handle our level. We use our own first and last position
      //  sets, so get them up front.
      //
      const first = nodeCur.firstPos();
      const last = nodeCur.lastPos();

      //
      //  For every position which is in our last position set, add all
      //  of our first position states to the follow set for that
      //  position.
      //
      for (let index = 0; index < this.fLeafCount; index++) {
        if (last.getBit(index)) fFollowList[index]!.union(first);
      }
    } else if (nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE) {
      // Recurse only
      this.calcFollowList((nodeCur as CMUniOp).getChild());
    }
  }

  /**
   * -1 is used to represent bad transitions in the transition table
   * entry for each state. So each entry is initialized to an all -1
   * array. This method creates a new entry and initializes it.
   */
  private makeDefStateList(): Int32Array {
    const retArray = new Int32Array(this.fElemMapSize);
    for (let index = 0; index < this.fElemMapSize; index++) retArray[index] = -1;
    return retArray;
  }

  /** Post tree build initialization. throws CMException */
  private postTreeBuildInit(nodeCur: CMNode, curIndex: number): number {
    const fLeafList = this.fLeafList ?? npe("DFAContentModel.fLeafList");
    const fLeafListType = this.fLeafListType ?? npe("DFAContentModel.fLeafListType");
    const setLeaf = (i: number, leaf: CMLeaf, type: number): void => {
      if (i < 0 || i >= fLeafList.length) throwJava("ArrayIndexOutOfBoundsException", String(i));
      fLeafList[i] = leaf;
      fLeafListType[i] = type;
    };

    // Set the maximum states on this node
    nodeCur.setMaxStates(this.fLeafCount);

    // Recurse as required
    if (
      (nodeCur.type() & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY ||
      (nodeCur.type() & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY_NS ||
      (nodeCur.type() & 0x0f) === XMLContentSpec.CONTENTSPECNODE_ANY_OTHER
    ) {
      // REVISIT: Don't waste these structures.
      const qname = new QName(-1, -1, -1, (nodeCur as CMAny).getURI());
      setLeaf(curIndex, new CMLeaf(qname, (nodeCur as CMAny).getPosition()), nodeCur.type());
      curIndex++;
    } else if (nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_CHOICE || nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_SEQ) {
      curIndex = this.postTreeBuildInit((nodeCur as CMBinOp).getLeft(), curIndex);
      curIndex = this.postTreeBuildInit((nodeCur as CMBinOp).getRight(), curIndex);
    } else if (
      nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_MORE ||
      nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_ONE_OR_MORE ||
      nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_ZERO_OR_ONE
    ) {
      curIndex = this.postTreeBuildInit((nodeCur as CMUniOp).getChild(), curIndex);
    } else if (nodeCur.type() === XMLContentSpec.CONTENTSPECNODE_LEAF) {
      //
      //  Put this node in the leaf list at the current index if its
      //  a non-epsilon leaf.
      //
      const node = (nodeCur as CMLeaf).getElement();
      if (node.localpart !== this.fEpsilonIndex) {
        setLeaf(curIndex, nodeCur as CMLeaf, XMLContentSpec.CONTENTSPECNODE_LEAF);
        curIndex++;
      }
    } else {
      throw new CMException(VAL_NIICM);
    }
    return curIndex;
  }
}
