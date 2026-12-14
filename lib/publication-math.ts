// A registry can supply presentation MathML without any TeX alternative.
// Keep the supported subset deliberately small. Unknown structures, missing
// operands and unsupported tokens must not turn into a different equation.
export const missingFormula = "⟦…⟧";

type Frame = { name: string; attrs: string; parts: string[]; text: string };
const variant = new Map([
  ["normal","mathrm"],["italic","mathit"],["bold","mathbf"],["double-struck","mathbb"],
  ["script","mathcal"],["fraktur","mathfrak"],["sans-serif","mathsf"],["monospace","mathtt"],
]);

function token(name:string, value:string, attrs:string) {
  // No commands or alignment instructions can originate in a MathML token.
  if (!value || /[\\^~\p{Cc}]|&(?:#\w+|[a-z]\w*);/iu.test(value)) return "";
  const text=value.replace(/[{}%$#&_]/g,"\\$&").replace(/−/g,"-");
  if (name==="mtext") return "\\text{"+text+"}";
  const style=attrs.match(/\bmathvariant\s*=\s*(["'])([^"']+)\1/i)?.[2];
  if (style) {
    const command=variant.get(style);
    return command ? "\\"+command+"{"+text+"}" : "";
  }
  return name==="mi" && /^[a-zA-Z]{2,}$/.test(text) ? "\\mathrm{"+text+"}" : text;
}

function expression(frame:Frame) {
  const {attrs,parts,text}=frame;
  const name=frame.name.split(":").at(-1)!;
  if (name==="mtext" && !parts.length && /^\s+$/u.test(text)) return "\\,";
  if (name==="mi"||name==="mn"||name==="mo"||name==="mtext")
    return parts.length ? "" : token(name,text.trim().replace(/\s+/g," "),attrs);
  if (text.trim()) return "";
  if (name==="mspace") return parts.length ? "" : "\\,";
  if (!parts.length || parts.every(s=>s==="\\,")) return "";
  if (parts.includes("\\,") && !["math","mrow","msqrt"].includes(name)) return "";
  const [a,b,c]=parts;
  const base=a.length===1 ? a : "{"+a+"}";
  switch(name) {
    case "math": case "mrow": return parts.join("");
    case "semantics": return parts.length===1 ? a : "";
    case "msqrt": return "\\sqrt{"+parts.join("")+"}";
    case "mroot": return parts.length===2 ? "\\sqrt[{"+b+"}]{"+a+"}" : "";
    case "mfrac": return parts.length===2 && !/\blinethickness\s*=/i.test(attrs) ? "\\frac{"+a+"}{"+b+"}" : "";
    case "msub": return parts.length===2 ? base+"_{"+b+"}" : "";
    case "msup": return parts.length===2 ? base+"^{"+b+"}" : "";
    case "msubsup": return parts.length===3 ? base+"_{"+b+"}^{"+c+"}" : "";
    default: return "";
  }
}

export function presentationMath(body:string,decode:(raw:string)=>string) {
  if (!body || body.length>32768) return "";
  const frames:Frame[]=[{name:"math",attrs:"",parts:[],text:""}];
  // Match exactly at the next tag. Never skip a malformed or unsupported
  // operand. A bound on both input and tree size keeps processing local.
  const tag=/<(\/?)((?:[\w.-]+:)?[\w-]+)((?:\s+[\w.:-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
  let nodes=0;
  for(let at=0;at<body.length;){
    const parent=frames.at(-1)!;
    if(body[at]!=="<"){
      const end=body.indexOf("<",at);
      parent.text+=decode(body.slice(at,end<0?body.length:end));
      at=end<0?body.length:end;
      continue;
    }
    tag.lastIndex=at;
    const match=tag.exec(body);
    if(!match)return "";
    at=tag.lastIndex;
    const [,close,name,attrs,self]=match;
    let current:Frame;
    if(close){
      if(self||attrs||frames.length===1||parent.name!==name)return "";
      current=frames.pop()!;
    } else {
      if(++nodes>512||frames.length>32)return "";
      current={name,attrs,parts:[],text:""};
      if(!self){frames.push(current);continue}
    }
    const part=expression(current);
    if(!part||part.length>4096)return "";
    frames.at(-1)!.parts.push(part);
  }
  const tex=frames.length===1?expression(frames[0]):"";
  return tex.length<=4096?tex:"";
}
