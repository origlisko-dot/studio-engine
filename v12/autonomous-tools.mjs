import {search} from '../v5/brain/search.mjs';import {audit} from '../v9/core/design.mjs';
export const engineTools=Object.freeze({
 research(args){const q=args?.query;if(typeof q!=='string'||!q.trim()||q.length>500)throw Error('Invalid research query');return {mode:'local-corpus-not-live-web',sources:search(q,3).map(({id,title,body,url,score})=>({id,title,body,url,score}))}},
 'design-audit'(args){const result=audit(args?.design);return {mode:'V9-deterministic-contrast',...result}}
});
