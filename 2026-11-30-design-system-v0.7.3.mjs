// Unslop by Damir Sokolovsky (@heydamir), CC BY 4.0.
// Cutnote adaptation: shared studio neutrals, orange cut marker and readable Korean type.
export const tokensCSS=`:root {
  color-scheme:light;
  --font-ui:"Segoe UI","Malgun Gothic",system-ui,sans-serif;
  --font-mono:"Cascadia Mono",Consolas,ui-monospace,monospace;
  --canvas:#f6f5f3;
  --surface:#ffffff;
  --raised:#f1f0ee;
  --ink:#191918;
  --secondary:#51514d;
  --muted:#686863;
  --line:#deded9;
  --accent:#cf4500;
  --accent-text:#923809;
  --selected:#fae9df;
  --positive:#258447;
  --negative:#9b241b;
  --control-radius:8px;
  --card-radius:16px;
  --panel-radius:20px;
  --ease:cubic-bezier(.22,1,.36,1);
  font-family:var(--font-ui);
  font-size:15px;
  line-height:1.6;
  color:var(--ink);
  background:var(--canvas);
}`;
export const reportCSS=`${tokensCSS}
body.cutnote-report{--bg:var(--canvas);--fg:var(--ink);--card:var(--surface);margin:0;padding:24px;background:var(--canvas);color:var(--ink);font:400 15px/1.7 var(--font-ui);overflow-wrap:anywhere}
.cutnote-report *{box-sizing:border-box}
.cutnote-report main{width:100%;max-width:1440px;margin:0 auto}
.cutnote-report h1{font-size:32px;line-height:1.2;font-weight:500;letter-spacing:0;margin:0 0 24px}
.cutnote-report h2{font-size:22px;line-height:1.35;font-weight:500;margin:0 0 16px}
.cutnote-report h3{font-size:18px;line-height:1.4;font-weight:500;margin:24px 0 12px}
.cutnote-report h4{font-size:15px;line-height:1.5;font-weight:600;color:var(--secondary);margin:20px 0 8px}
.cutnote-report strong,.cutnote-report b{font-weight:600}
.cutnote-report p{margin:0 0 16px}
.cutnote-report .card{padding:24px;margin:0 0 24px;border:1px solid var(--line);border-radius:var(--card-radius);background:var(--surface)}
.cutnote-report table{width:100%;max-width:100%;border-collapse:collapse;font-size:14px;margin:16px 0;display:block;overflow:auto;font-variant-numeric:tabular-nums}
.cutnote-report th,.cutnote-report td{padding:12px 16px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;line-height:1.7}
.cutnote-report th{background:var(--raised);color:var(--secondary);font-weight:500}
.cutnote-report tbody tr:hover{background:var(--raised)}
.cutnote-report img{max-width:100%;height:auto;border-radius:8px}
.cutnote-report img.sb{display:block;margin:16px 0}
.cutnote-report pre{font:inherit;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%}
.cutnote-report pre.prompt,.cutnote-report code{background:var(--raised);border-radius:8px}
.cutnote-report pre.prompt{padding:16px;font-size:14px}
.cutnote-report code{padding:2px 4px;font-family:var(--font-mono);font-size:13px}
.cutnote-report details{margin:16px 0;padding:12px 16px;border:1px solid var(--line);border-radius:12px}
.cutnote-report summary{cursor:pointer;font-weight:500;color:var(--ink)}
.cutnote-report details[open]>summary{margin-bottom:16px}
.cutnote-report ul,.cutnote-report ol{margin:0 0 16px;padding-left:24px}
.cutnote-report li{margin:8px 0}
.cutnote-report a{color:var(--accent-text);text-underline-offset:4px}
.cutnote-report :is(a,button,summary):focus-visible{outline:2px solid var(--accent);outline-offset:4px}
.cutnote-report button{font:500 14px var(--font-ui);min-height:40px;padding:8px 16px;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:var(--control-radius)}
.cutnote-report video,.cutnote-report audio{max-width:100%}
.cutnote-report-intro{padding:0 0 32px;border-bottom:1px solid var(--line);margin-bottom:32px}
@media(max-width:640px){body.cutnote-report{padding:16px}.cutnote-report h1{font-size:28px}.cutnote-report .card{padding:16px}.cutnote-report th,.cutnote-report td{padding:12px}}
@media print{body.cutnote-report{padding:0;background:white;font-size:12px}.cutnote-report .card{padding:0;border:0}.cutnote-report table{display:table;font-size:11px}.cutnote-report h1,.cutnote-report h2,.cutnote-report h3{break-after:avoid}.cutnote-report tr,.cutnote-report img{break-inside:avoid}}
`;
export function styleReportHtml(html){
 if(typeof html!=='string')throw new TypeError('HTML text required');
 if(html.includes('<style data-cutnote-design="0.7.3">'))return html;
 const style='<style data-cutnote-design="0.7.3">/* Unslop by Damir Sokolovsky, CC BY 4.0; Cutnote adaptation */\n'+reportCSS+'</style>';
 let output=/<\/head\s*>/i.test(html)?html.replace(/<\/head\s*>/i,()=>style+'</head>'):style+html;
 output=output.replace(/<body\b([^>]*)>/i,(_,attributes)=>{
  const classes=/\bclass=(['"])(.*?)\1/i;
  if(classes.test(attributes))return '<body'+attributes.replace(classes,(_,quote,value)=>'class='+quote+value+' cutnote-report'+quote)+'>';
  return '<body'+attributes+' class="cutnote-report">';
 });
 return output;
}
