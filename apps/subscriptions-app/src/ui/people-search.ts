import { useEffect, useRef, useState } from 'react';

import { type PersonHit, searchPeople } from 'src/ui/forms-api';

// The people search of Home and the alta, in one place (#241). Home searched on
// every key, painted whichever answer came back last — not always the one for
// what was typed last — and said «nobody» when the search itself had failed.

/** How long after the last key the search goes out. */
const DEBOUNCE_MS = 300;

/** Shorter than this, nothing is searched: two letters are still a guess. */
const MIN_LENGTH = 2;

export type PeopleSearch = {
  /** `failed` is its own answer: «could not search» is not «nobody». */
  status: 'idle' | 'searching' | 'done' | 'failed';
  hits: PersonHit[];
  /** More people match than the search brings: another word narrows it. */
  more: boolean;
};

const IDLE: PeopleSearch = { status: 'idle', hits: [], more: false };

export const usePeopleSearch = (term: string, enabled = true): PeopleSearch => {
  const [state, setState] = useState<PeopleSearch>(IDLE);
  // Every search gets a ticket; an answer that is not the latest one is dropped.
  const latest = useRef(0);

  useEffect(() => {
    const query = term.trim();
    const ticket = ++latest.current;

    if (!enabled || query.length < MIN_LENGTH) {
      setState(IDLE);

      return;
    }

    const timer = setTimeout(() => {
      setState((current) => ({ ...current, status: 'searching' }));
      searchPeople(query)
        .then(({ hits, more }) => {
          if (ticket === latest.current) setState({ status: 'done', hits, more });
        })
        .catch(() => {
          if (ticket === latest.current) setState({ status: 'failed', hits: [], more: false });
        });
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [term, enabled]);

  return state;
};
