import {bm25} from '../../v4/core/knowledge.mjs';import {corpus} from './corpus.mjs';
export function search(query,limit=5){if(!Number.isInteger(limit)||limit<1||limit>20)throw Error('Invalid limit');return bm25(query,corpus,limit)}
