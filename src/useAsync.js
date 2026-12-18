import { useEffect, useState } from 'react';

// The result of an async call, redone whenever `key` changes. Until the call for the
// current key finishes, `loading` is true (an older result is never shown).
export const useAsync = (key, run) => {
    const [res, setRes] = useState({ key: null, value: undefined, error: null });
    useEffect(() => {
        let alive = true;
        run().then(
            value => alive && setRes({ key, value, error: null }),
            error => alive && setRes({ key, value: undefined, error }),
        );
        return () => { alive = false; };
        // `run` is a fresh closure each render; `key` says when it matters.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    const current = res.key === key;
    return { loading: !current, value: current ? res.value : undefined, error: current ? res.error : null };
};
