import {PDFDocument,rgb,PDFFont,PDFPage} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {Buffer} from 'node:buffer';
import {CBC_COVER_JPG_BASE64,CBC_END_JPG_BASE64,CBC_ARABIC_FONT_BASE64} from './pdf-brand-assets';
import {CBC_LATIN_FONT_BASE64} from './pdf-latin-font';

type TranscriptBrandMeta={
  courseName?:string;
  chapter?:string;
  contributor?:string;
  originalFilename?:string;
};

const WHITE=rgb(245/255,245/255,247/255);
const ICE=rgb(226/255,232/255,244/255);

function clean(value:unknown,fallback:string){
  const s=String(value||'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim();
  return s||fallback;
}
function filenameTitle(value:unknown){
  return clean(value,'Academic Transcript').replace(/\.pdf$/i,'');
}
function isArabicChar(ch:string){return /[\u0600-\u06FF]/.test(ch)}
function hasArabic(value:string){return /[\u0600-\u06FF]/.test(value)}
function embeddedBytes(base64:string){
  return new Uint8Array(Buffer.from(base64,'base64'));
}

type TextRun={text:string;font:PDFFont};

function splitRuns(text:string,arabicFont:PDFFont,latinFont:PDFFont):TextRun[]{
  const runs:TextRun[]=[];
  let current='';
  let currentArabic:boolean|null=null;

  for(const ch of Array.from(text)){
    if(/\s/.test(ch)){
      current+=ch;
      continue;
    }
    const arabic=isArabicChar(ch);
    if(currentArabic===null){
      currentArabic=arabic;
      current=ch;
      continue;
    }
    if(arabic===currentArabic){
      current+=ch;
    }else{
      if(current)runs.push({text:current,font:currentArabic?arabicFont:latinFont});
      current=ch;
      currentArabic=arabic;
    }
  }
  if(current)runs.push({text:current,font:currentArabic?arabicFont:latinFont});

  // Arabic base direction: keep glyph order inside every run, but place
  // script runs from right to left. Latin phrases remain internally LTR.
  return hasArabic(text)?runs.reverse():runs;
}

function runWidth(run:TextRun,size:number){
  return run.font.widthOfTextAtSize(run.text,size);
}

function fitRuns(runs:TextRun[],start:number,min:number,maxWidth:number){
  let size=start;
  const width=()=>runs.reduce((sum,run)=>sum+runWidth(run,size),0);
  while(size>min&&width()>maxWidth)size-=1;
  const finalWidth=width();
  if(finalWidth>maxWidth)throw new Error('Transcript cover text exceeds the available width');
  return {size,width:finalWidth};
}

function drawCenteredAt(
  page:PDFPage,
  arabicFont:PDFFont,
  latinFont:PDFFont,
  text:string,
  centerX:number,
  centerYFromTop:number,
  start:number,
  min:number,
  maxWidth:number,
  color=WHITE
){
  const runs=splitRuns(text,arabicFont,latinFont);
  const {size,width}=fitRuns(runs,start,min,maxWidth);
  let x=centerX-width/2;
  // Use actual font advances to center each script run in the available space.
  const y=page.getHeight()-(centerYFromTop*page.getHeight())-(size*0.35);

  for(const run of runs){
    page.drawText(run.text,{x,y,size,font:run.font,color});
    x+=runWidth(run,size);
  }
}

export async function addCodeBlueTranscriptPages(input:ArrayBuffer|Uint8Array,meta:TranscriptBrandMeta={}){
  const coverBytes=embeddedBytes(CBC_COVER_JPG_BASE64);
  const endBytes=embeddedBytes(CBC_END_JPG_BASE64);
  const fontBytes=embeddedBytes(CBC_ARABIC_FONT_BASE64);
  const latinBytes=embeddedBytes(CBC_LATIN_FONT_BASE64);
  const arabicCoverage=fontkit.create(fontBytes) as {hasGlyphForCodePoint:(code:number)=>boolean};
  const latinCoverage=fontkit.create(latinBytes) as {hasGlyphForCodePoint:(code:number)=>boolean};

  const src=await PDFDocument.load(input,{ignoreEncryption:false});
  if(src.getPageCount()===0)throw new Error('Transcript PDF has no pages');
  const out=await PDFDocument.create();
  out.registerFontkit(fontkit);

  const [coverImage,endImage,arabicFont,latinFont]=await Promise.all([
    out.embedJpg(coverBytes),
    out.embedJpg(endBytes),
    out.embedFont(fontBytes,{subset:true}),
    out.embedFont(latinBytes,{subset:true})
  ]);

  const W=960,H=540;
  const course=clean(meta.courseName,'CBC Academic Course');
  const fileName=filenameTitle(meta.originalFilename||meta.chapter);
  const contributor=String(meta.contributor||'').trim();
  if(!contributor)throw new Error('A creator name is required for the transcript cover');
  for(const value of [course,fileName,contributor])for(const ch of value){
    if(isArabicChar(ch)&&!arabicCoverage.hasGlyphForCodePoint(ch.codePointAt(0)!))
      throw new Error('Transcript cover font does not support an Arabic character');
    if(!isArabicChar(ch)&&!latinCoverage.hasGlyphForCodePoint(ch.codePointAt(0)!))
      throw new Error('Transcript cover font does not support a Latin or symbol character');
  }

  out.setTitle(String(meta.originalFilename||meta.chapter||'CBC Transcript'));
  out.setAuthor(String(meta.contributor||'Code Blue Crew'));
  out.setSubject(String(meta.courseName||'Code Blue Crew Academic Transcript'));
  out.setCreator('Code Blue Crew Library');

  const cover=out.addPage([W,H]);
  cover.drawImage(coverImage,{x:0,y:0,width:W,height:H});

  // Keep the approved CBC artwork and footer intact. All three values sit in
  // the clear middle area, measured from the template rather than the logo.
  drawCenteredAt(cover,arabicFont,latinFont,course,W/2,0.50,23,17,800,WHITE);
  drawCenteredAt(cover,arabicFont,latinFont,fileName,W/2,0.60,20,15,800,ICE);
  drawCenteredAt(cover,arabicFont,latinFont,contributor,W/2,0.70,18,14,760,WHITE);

  const copied=await out.copyPages(src,src.getPageIndices());
  copied.forEach(p=>out.addPage(p));

  const end=out.addPage([W,H]);
  end.drawImage(endImage,{x:0,y:0,width:W,height:H});

  return out.save({useObjectStreams:true});
}
