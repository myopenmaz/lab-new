/** Parse a single RFC 9110 byte range for a known object size. */
export function parsePdfRange(header:string,size:number):{start:number;end:number}|null{
 if(!Number.isSafeInteger(size)||size<=0)return null;
 const match=/^bytes=(\d*)-(\d*)$/i.exec(header.trim());
 if(!match||(!match[1]&&!match[2]))return null;
 const first=match[1]?Number(match[1]):null;
 const last=match[2]?Number(match[2]):null;
 if((first!==null&&!Number.isSafeInteger(first))||(last!==null&&!Number.isSafeInteger(last)))return null;
 if(first===null){if(!last||last<=0)return null;return {start:Math.max(0,size-last),end:size-1};}
 if(first>=size||first<0||last!==null&&last<first)return null;
 return {start:first,end:Math.min(last??size-1,size-1)};
}
