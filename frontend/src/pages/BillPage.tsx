import { useEffect, useRef, useState } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, Image as ImageIcon, Pencil, Printer, Share2 } from "lucide-react";
import { getBill, resolveMediaUrl } from "../services/api";
import { ErrorState } from "../components/ErrorState";
import { InvoiceHeader } from "../components/InvoiceHeader";
import { LoadingState } from "../components/LoadingState";
import type { Invoice } from "../types";

const date=(v:string)=>new Date(v).toLocaleDateString("en-GB",{day:"2-digit",month:"2-digit",year:"numeric"});
const INVOICE_CAPTURE_WIDTH = 794; // A4 width at 96 CSS DPI.
const invoiceImageGroupKey = (line: { id?: string; orderId?: string | null; orderNo?: string | null; imagePath?: string | null; description?: string | null }) =>
  line.orderId ? "order:" + line.orderId + ":image:" + (line.imagePath || line.description?.trim() || line.id || "") : line.orderNo?.trim() ? "order-no:" + line.orderNo.trim().toLowerCase() + ":image:" + (line.imagePath || line.description?.trim() || line.id || "") : "line:" + (line.id ?? "");
const invoiceColumnWidths = (showOrderDate: boolean, showOrderDetails: boolean) => {
  if (showOrderDate && showOrderDetails) return ["13%", "15%", "22%", "11%", "10%", "15%", "14%"];
  if (showOrderDate) return ["15%", "20%", "17%", "12%", "19%", "17%"];
  if (showOrderDetails) return ["15%", "26%", "17%", "12%", "15%", "15%"];
  return ["18%", "22%", "14%", "23%", "23%"];
};

function words(n:number){
  const ones=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
  const tens=["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
  const under100=(x:number)=>x<20?ones[x]:tens[Math.floor(x/10)]+(x%10?" "+ones[x%10]:"");
  const under1000=(x:number)=>x<100?under100(x):(ones[Math.floor(x/100)]+" hundred"+(x%100?" "+under100(x%100):""));
  if(n===0)return "Zero";
  const dinars=Math.floor(n/1000), fils=n%1000; let out="";
  if(dinars>=1000000)out+=under1000(Math.floor(dinars/1000000))+" million ";
  if(dinars%1000000>=1000)out+=under1000(Math.floor((dinars%1000000)/1000))+" thousand ";
  if(dinars%1000)out+=under1000(dinars%1000)+" ";
  out+="Kuwaiti Dinar"; if(fils)out+=" and "+String(fils).padStart(3,"0")+" Fils";
  return out.trim()+" only";
}

export function BillPage(){
 const {id}=useParams(); const [invoice,setInvoice]=useState<Invoice|null>(null); const [error,setError]=useState(""); const [busy,setBusy]=useState(false); const invoiceRef=useRef<HTMLElement|null>(null);

 async function createInvoiceCanvas(){
   if(!invoiceRef.current)throw new Error("Invoice is not ready");
   await document.fonts?.ready;

   // Render a dedicated A4-width copy for downloads. This prevents the
   // mobile viewport/overflow container from clipping the right side of
   // the invoice when html2canvas captures it.
   const source=invoiceRef.current;
   const clone=source.cloneNode(true) as HTMLElement;
   clone.style.width=`${INVOICE_CAPTURE_WIDTH}px`;
   clone.style.minWidth=`${INVOICE_CAPTURE_WIDTH}px`;
   clone.style.maxWidth=`${INVOICE_CAPTURE_WIDTH}px`;
   clone.style.boxSizing="border-box";
   clone.style.position="absolute";
   clone.style.left="-100000px";
   clone.style.top="0";
   clone.style.margin="0";
   clone.style.overflow="visible";
   clone.style.backgroundColor="#ffffff";

   const tableWrap=clone.querySelector<HTMLElement>("[data-invoice-table-wrap]");
   if(tableWrap){
     tableWrap.style.overflow="visible";
     tableWrap.style.width="100%";
   }

   const table=clone.querySelector<HTMLTableElement>("[data-invoice-table]");
   if(table){
     table.style.width="100%";
     table.style.minWidth="0";
     table.style.maxWidth="100%";
     table.style.tableLayout="fixed";
     table.style.borderCollapse="collapse";

     const widths=invoiceColumnWidths(showOrderDate,showOrderDetails);
     table.querySelectorAll<HTMLElement>("colgroup col").forEach((column,index)=>{if(widths[index])column.style.width=widths[index];});
     table.querySelectorAll("tr").forEach(row=>{
       row.querySelectorAll<HTMLElement>("th,td").forEach(cell=>{
         cell.style.maxWidth="none";
         cell.style.overflowWrap="anywhere";
         cell.style.wordBreak="break-word";
         cell.style.whiteSpace="normal";
       });
     });
   }

   clone.querySelectorAll<HTMLElement>("[data-invoice-nowrap]").forEach(el=>{
     el.style.whiteSpace="normal";
     el.style.overflowWrap="anywhere";
     el.style.wordBreak="break-word";
   });

   document.body.appendChild(clone);
   try{
     await Promise.all(Array.from(clone.querySelectorAll("img")).map(img=>{
       if(img.complete)return Promise.resolve();
       return new Promise<void>(resolve=>{img.addEventListener("load",()=>resolve(),{once:true});img.addEventListener("error",()=>resolve(),{once:true});});
     }));
     await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
     const canvas = await html2canvas(clone,{
       backgroundColor:"#ffffff",
       scale:2,
       useCORS:true,
       allowTaint:false,
       logging:false,
       width:INVOICE_CAPTURE_WIDTH,
       windowWidth:INVOICE_CAPTURE_WIDTH
     });
     const scale = canvas.width / clone.offsetWidth;
     const table = clone.querySelector<HTMLTableElement>("[data-invoice-table]");
     const headerRow = table?.querySelector("thead tr");
     const headerRect = headerRow?.getBoundingClientRect();
     const cloneTop = clone.getBoundingClientRect().top;
     const rowBounds = Array.from(table?.querySelectorAll("tbody tr, tfoot tr") ?? []).map(row => {
       const rect = row.getBoundingClientRect();
       return { top: Math.round((rect.top - cloneTop) * scale), bottom: Math.round((rect.bottom - cloneTop) * scale) };
     });
     const headerBounds = headerRect ? {
       top: Math.round((headerRect.top - cloneTop) * scale),
       height: Math.round(headerRect.height * scale)
     } : { top: 0, height: 0 };
     return { canvas, rowBounds, headerBounds };
   }finally{
     clone.remove();
   }
 }

 async function createInvoiceImage(){
   const {canvas}=await createInvoiceCanvas();
   return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Unable to create invoice image")),"image/png"));
 }

 async function downloadImage(){
   if(!invoice)return;
   setBusy(true);setError("");
   try{
     const blob=await createInvoiceImage();const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`invoice-${invoice.invoiceNo}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }catch(e){setError(e instanceof Error?e.message:"Unable to create invoice image");}finally{setBusy(false);}
 }

 async function createInvoicePdfParts(){
   if(!invoiceRef.current)throw new Error("Invoice is not ready");
   await document.fonts?.ready;
   const clone=invoiceRef.current.cloneNode(true) as HTMLElement;
   clone.style.width=INVOICE_CAPTURE_WIDTH+"px";clone.style.minWidth=INVOICE_CAPTURE_WIDTH+"px";clone.style.maxWidth=INVOICE_CAPTURE_WIDTH+"px";
   clone.style.boxSizing="border-box";clone.style.position="absolute";clone.style.left="-100000px";clone.style.top="0";clone.style.margin="0";clone.style.overflow="visible";clone.style.backgroundColor="#fff";
   const wrap=clone.querySelector<HTMLElement>("[data-invoice-table-wrap]");if(wrap){wrap.style.overflow="visible";wrap.style.width="100%";}
   const table=clone.querySelector<HTMLTableElement>("[data-invoice-table]");if(!table)throw new Error("Invoice table is missing");
   table.style.width="100%";table.style.minWidth="0";table.style.maxWidth="100%";table.style.tableLayout="fixed";table.style.borderCollapse="collapse";table.style.fontSize="14px";table.style.lineHeight="1.35";
   const widths=invoiceColumnWidths(showOrderDate,showOrderDetails);
   table.querySelectorAll<HTMLElement>("colgroup col").forEach((column,index)=>{if(widths[index])column.style.width=widths[index];});
   table.querySelectorAll("thead tr, tbody tr, tfoot tr").forEach(row=>row.querySelectorAll<HTMLElement>("th,td").forEach(cell=>{cell.style.maxWidth="none";cell.style.overflowWrap="anywhere";cell.style.wordBreak="normal";cell.style.whiteSpace="normal";cell.style.fontSize="14px";cell.style.lineHeight="1.35";cell.style.padding="7px 6px";cell.style.verticalAlign="middle";}));
   table.querySelectorAll<HTMLElement>("tbody td:nth-child(2)").forEach(cell=>{cell.style.fontSize="13px";});
   clone.querySelectorAll<HTMLElement>("[data-invoice-design-image]").forEach(image=>{image.style.height="88px";image.style.maxHeight="88px";image.style.objectFit="contain";});
   clone.querySelectorAll<HTMLElement>("[data-invoice-nowrap]").forEach(el=>{el.style.whiteSpace="normal";el.style.overflowWrap="break-word";el.style.wordBreak="normal";});
   document.body.appendChild(clone);
   try{
     await Promise.all(Array.from(clone.querySelectorAll("img")).map(async img=>{if(!img.complete)await new Promise<void>(resolve=>{img.addEventListener("load",()=>resolve(),{once:true});img.addEventListener("error",()=>resolve(),{once:true});});if(img.decode)try{await img.decode();}catch{/* ignore decode failure during PDF capture */}}));
     await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
     const capture=(element:HTMLElement)=>html2canvas(element,{backgroundColor:"#fff",scale:2,useCORS:true,allowTaint:false,logging:false,width:INVOICE_CAPTURE_WIDTH,windowWidth:INVOICE_CAPTURE_WIDTH});
     const header=clone.querySelector<HTMLElement>("[data-invoice-header]");const summary=clone.querySelector<HTMLElement>("[data-invoice-summary]");const footer=clone.querySelector<HTMLElement>("[data-invoice-footer]");
     if(!header||!summary||!footer)throw new Error("Invoice print sections are incomplete");
     const makeTablePart=(sectionName:"thead"|"tbody"|"tfoot",bodyRows?:Element[])=>{const w=document.createElement("div");w.style.width=INVOICE_CAPTURE_WIDTH+"px";w.style.background="#fff";const t=table.cloneNode(false) as HTMLTableElement;t.style.width="100%";t.style.minWidth="0";t.style.maxWidth="100%";const columns=table.querySelector("colgroup");if(columns)t.appendChild(columns.cloneNode(true));if(sectionName==="tbody"){const body=document.createElement("tbody");bodyRows?.forEach(row=>body.appendChild(row.cloneNode(true)));t.appendChild(body);}else{const section=table.querySelector(sectionName);if(section)t.appendChild(section.cloneNode(true));}w.appendChild(t);clone.appendChild(w);return w;};
     const tableHeader=await capture(makeTablePart("thead"));const rows:HTMLCanvasElement[]=[];
     const bodyRows=Array.from(table.querySelectorAll("tbody tr"));
     for(let index=0;index<bodyRows.length;){
       const rowSpan=Number(bodyRows[index].querySelector("td")?.getAttribute("rowspan")??1);
       const group=bodyRows.slice(index,index+Math.max(1,rowSpan));
       rows.push(await capture(makeTablePart("tbody",group)));
       index+=group.length;
     }
     const footerWrap=document.createElement("div");footerWrap.style.width=INVOICE_CAPTURE_WIDTH+"px";footerWrap.style.background="#fff";footerWrap.appendChild(makeTablePart("tfoot"));footerWrap.appendChild(footer.cloneNode(true));clone.appendChild(footerWrap);
     return {header:await capture(header),summary:await capture(summary),tableHeader,rows,footer:await capture(footerWrap)};
   }finally{clone.remove();}
 }

 async function downloadPdf(){
   if(!invoice)return;
   setBusy(true);setError("");
   try{
     const parts=await createInvoicePdfParts();
     const pdf=new jsPDF({orientation:"portrait",unit:"mm",format:"a4"});
     const pageWidth=pdf.internal.pageSize.getWidth(),pageHeight=pdf.internal.pageSize.getHeight(),margin=8;
     const contentWidth=pageWidth-margin*2,bottom=pageHeight-margin;
     const imageHeight=(canvas:HTMLCanvasElement)=>canvas.height*contentWidth/canvas.width;
     let y=margin;
     const addCanvas=(canvas:HTMLCanvasElement)=>{const h=imageHeight(canvas);pdf.addImage(canvas.toDataURL("image/jpeg",0.96),"JPEG",margin,y,contentWidth,h);y+=h;};
     const firstPageHeight=imageHeight(parts.header)+imageHeight(parts.summary)+imageHeight(parts.tableHeader);
     if(firstPageHeight>bottom-margin)throw new Error("The invoice header and table heading exceed the printable page area. Please shorten unusually long header details.");
     addCanvas(parts.header);addCanvas(parts.summary);addCanvas(parts.tableHeader);
     for(const row of parts.rows){const h=imageHeight(row);if(y+h>bottom){pdf.addPage();y=margin;addCanvas(parts.tableHeader);}if(y+h>bottom)throw new Error("An invoice row is taller than the available PDF page height");addCanvas(row);}
     const footerHeight=imageHeight(parts.footer);if(y+footerHeight>bottom){pdf.addPage();y=margin;}if(y+footerHeight>bottom)throw new Error("Invoice totals and signatures do not fit together on one page");addCanvas(parts.footer);
     pdf.save("invoice-"+invoice.invoiceNo+".pdf");
   }catch(e){setError(e instanceof Error?e.message:"Unable to create invoice PDF");}finally{setBusy(false);}
 }


 async function shareImage(){
   if(!invoice)return;
   setBusy(true);setError("");
   try{
     const blob=await createInvoiceImage();
     const file=new File([blob],`invoice-${invoice.invoiceNo}.png`,{type:"image/png"});
     if(!navigator.share || !navigator.canShare || !navigator.canShare({files:[file]})){
       throw new Error("Direct image sharing requires HTTPS and a browser/device that supports file sharing. Please use Download Image on this device.");
     }
     await navigator.share({title:`Invoice ${invoice.invoiceNo}`,text:`Invoice ${invoice.invoiceNo}`,files:[file]});
   }catch(e){
     if(e instanceof DOMException && e.name==="AbortError")return;
     setError(e instanceof Error?e.message:"Unable to share invoice image");
   }finally{setBusy(false);}
 }

 useEffect(()=>{if(id)getBill(id).then(r=>setInvoice(r.data)).catch(e=>setError(e instanceof Error?e.message:"Unable to load invoice"));},[id]);
 if(error&&!invoice)return <ErrorState message={error}/>; if(!invoice)return <LoadingState label="Loading invoice…"/>;
 const shop=invoice.shop ?? invoice.order?.shop ?? null, customer=invoice.customer ?? invoice.order?.customer ?? null;
 const totalQty=invoice.lines.reduce((s,l)=>s+l.quantity,0);
 const itemsSubtotalFils=invoice.lines.reduce((s,l)=>s+l.totalFils,0);
 const rawMaterialPriceFils=invoice.rawMaterialPriceFils && invoice.rawMaterialPriceFils > 0 ? invoice.rawMaterialPriceFils : null;
 const rawMaterialDetails=invoice.rawMaterialDetails?.trim() || "";
 const hasRawMaterial=Boolean(invoice.rawMaterialImagePath || rawMaterialDetails || rawMaterialPriceFils !== null);
 const showOrderDate=invoice.lines.some(line=>Boolean(line.orderDate));
 const showOrderDetails=invoice.lines.some(line=>Boolean(line.description.trim()));
 const columnWidths=invoiceColumnWidths(showOrderDate,showOrderDetails);
 const totalColumns=5+(showOrderDate?1:0)+(showOrderDetails?1:0);

 const statusStyles: Record<string, string> = {
   PAID: "border-emerald-300/35 bg-emerald-500/20 text-emerald-100",
   PARTIAL: "border-amber-300/35 bg-amber-500/20 text-amber-100",
   UNPAID: "border-rose-300/35 bg-rose-500/20 text-rose-100",
 };

 return <div className="mx-auto max-w-[1080px] space-y-4 sm:space-y-5">
   {/* Pocket Sheet deep teal header */}
   <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#10343B] px-4 py-3.5 text-white shadow-sm print:hidden sm:px-5 sm:py-4">
     <div className="min-w-0">
       <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9CC0C5]">Invoices</p>
       <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
         <h3 className="truncate text-xl font-bold leading-tight tabular-nums sm:text-2xl">{invoice.invoiceNo}</h3>
         {invoice.paymentStatus && (
           <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusStyles[invoice.paymentStatus] ?? "border-white/20 bg-white/10 text-white"}`}>
             {invoice.paymentStatus}
           </span>
         )}
       </div>
       <p className="mt-0.5 truncate text-xs text-[#B6D0D4]">
         {customer?.name ?? "Customer"} · {date(invoice.issuedAt)} · {totalQty} pcs · KWD {(invoice.totalFils/1000).toFixed(3)}
       </p>
     </div>
     <div className="flex flex-wrap items-center gap-2">
       <Link to="/bills" className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20">
         <ArrowLeft className="h-3.5 w-3.5" /> Back to Bills
       </Link>
       <Link to={`/bills?edit=${invoice.id}`} className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20">
         <Pencil className="h-3.5 w-3.5" /> Edit Invoice
       </Link>
     </div>
   </div>

   {/* Action toolbar card */}
   <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE4E2] bg-white p-3 shadow-[0_2px_10px_rgba(16,52,59,0.04)] print:hidden sm:flex-row sm:items-center sm:justify-between sm:px-4">
     <div className="flex flex-wrap gap-2">
       <button disabled={busy} onClick={()=>void downloadPdf()} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0F766E] hover:shadow-[0_6px_14px_rgba(13,148,136,0.26)] active:scale-[0.98] disabled:opacity-50">
         <Download className="h-3.5 w-3.5" /> Download PDF
       </button>
       <button disabled={busy} onClick={()=>void downloadImage()} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#CBE7E3] bg-[#F2FAF9] px-4 py-2 text-xs font-semibold text-[#0F766E] transition hover:bg-[#E6F7F5] disabled:opacity-50">
         <ImageIcon className="h-3.5 w-3.5" /> Download Image
       </button>
       <button disabled={busy} onClick={()=>void shareImage()} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE4E2] bg-white px-4 py-2 text-xs font-semibold text-[#102A2E] transition hover:border-[#0D9488] hover:bg-[#F8FAFA] disabled:opacity-50">
         <Share2 className="h-3.5 w-3.5" /> {busy?"Preparing…":"Share Image"}
       </button>
       <button disabled={busy} onClick={()=>window.print()} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE4E2] bg-white px-4 py-2 text-xs font-semibold text-[#102A2E] transition hover:border-[#0D9488] hover:bg-[#F8FAFA] disabled:opacity-50">
         <Printer className="h-3.5 w-3.5" /> Print
       </button>
     </div>
     <span className="hidden rounded-full border border-[#DCE4E2] bg-[#F8FAFA] px-3 py-1 text-xs font-semibold text-[#0F766E] tabular-nums sm:inline-flex">
       {totalQty} pcs · KWD {(invoice.totalFils/1000).toFixed(3)}
     </span>
   </div>

   {error&&<div className="rounded-2xl border border-amber-200 bg-[#F8F2E8] p-3.5 text-sm text-[#5C4422] print:hidden">{error}</div>}

   {/* Pocket Sheet preview frame around printable invoice paper */}
   <div className="rounded-2xl border border-[#DCE4E2] bg-[#E5ECEB] p-2.5 shadow-sm pocket-pop print:animate-none print:rounded-none print:border-0 print:bg-transparent print:p-0 print:shadow-none sm:p-4">
     <div className="mb-2.5 flex items-center justify-between gap-2 px-1 print:hidden">
       <div>
         <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C7377]">Customer Bill</p>
         <p className="text-sm font-bold text-[#102A2E]">Ready to Print / Share</p>
       </div>
       <span className="rounded-full border border-[#DCE4E2] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">A4 Format</span>
     </div>

     <article ref={invoiceRef} className="invoice-paper invoice-printable min-w-0 w-full overflow-hidden rounded-xl border border-[#DCE4E2] bg-white p-3 text-slate-900 shadow-md sm:p-5 md:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
       <div data-invoice-header><InvoiceHeader shop={shop} /></div>

       <div data-invoice-summary><div className="py-2 text-center"><h1 className="text-xl font-bold underline">INVOICE</h1></div>

       <div className="grid gap-3 border-y border-[#1A3A40] py-2.5 text-sm sm:grid-cols-2">
         <div><p className="font-bold">Bill To</p><p data-invoice-nowrap>{customer?.name ?? "Customer"}</p>{invoice.subject && <p className="text-xs text-slate-600">Subject: {invoice.subject}</p>}{customer?.phone?.trim() && customer.phone.trim().toLowerCase() !== "not provided" && <p data-invoice-nowrap>Phone: {customer.phone}</p>}{customer?.address?.trim() && customer.address.trim().toLowerCase() !== "not provided" && <p className="break-words">{customer.address}</p>}</div>
         <div className="sm:text-right"><p data-invoice-nowrap>Invoice Date: <strong className="tabular-nums">{date(invoice.issuedAt)}</strong></p><p data-invoice-nowrap>Invoice No: <strong className="tabular-nums">{invoice.invoiceNo}</strong></p>{invoice.modelNo&&<p data-invoice-nowrap>Model No: <strong>{invoice.modelNo}</strong></p>}</div>
       </div></div>

       <div data-invoice-table-wrap className="mt-2.5 overflow-x-auto border border-[#1A3A40]">
         <table data-invoice-table className="w-full min-w-[640px] table-fixed border-collapse text-[12px] leading-snug sm:text-[13px]">
          <colgroup>{columnWidths.map((width,index)=><col key={index} style={{width}}/>)}</colgroup>
          <thead>
            <tr className="bg-[#ECF6F5]">
              <th className="break-words border border-[#1A3A40] p-1.5 align-middle">Image</th>
              {showOrderDate&&<th className="break-words border border-[#1A3A40] p-1.5 align-middle">Order Date &amp; Time</th>}
              {showOrderDetails&&<th className="break-words border border-[#1A3A40] p-1.5 align-middle">Order Details</th>}
              <th className="break-words border border-[#1A3A40] p-1.5 align-middle">Size</th>
              <th className="border border-[#1A3A40] p-1.5 align-middle">Quantity</th>
              <th className="break-words border border-[#1A3A40] p-1.5 align-middle">Rate Per Piece<br/>(K.D.)</th>
              <th className="break-words border border-[#1A3A40] p-1.5 align-middle">Total</th>
            </tr>
          </thead>
          <tbody>{invoice.lines.map((line,index)=>{
            const groupKey=invoiceImageGroupKey(line);
            const firstImageRow=index===0||invoiceImageGroupKey(invoice.lines[index-1])!==groupKey;
            const nextGroupOffset=firstImageRow?invoice.lines.slice(index).findIndex((item,offset)=>offset>0&&invoiceImageGroupKey(item)!==groupKey):0;
            const rowSpan=firstImageRow?(nextGroupOffset===-1?invoice.lines.length-index:nextGroupOffset):1;
            const groupImagePath=firstImageRow?invoice.lines.slice(index,index+rowSpan).find(item=>item.imagePath)?.imagePath:null;
            return <tr key={line.id} className="align-middle">
              {firstImageRow&&<td rowSpan={rowSpan} className="border border-[#1A3A40] p-1 text-center align-middle">{groupImagePath?<img data-invoice-design-image src={resolveMediaUrl(groupImagePath)} className="mx-auto h-32 w-full max-w-full object-contain" alt="Design"/>:"—"}</td>}
              {showOrderDate&&<td className="break-words border border-[#1A3A40] p-1.5 text-center text-[11px] align-middle">{line.orderDate?new Date(line.orderDate).toLocaleString("en-GB"):"—"}</td>}
              {showOrderDetails&&firstImageRow&&<td rowSpan={rowSpan} className="break-words border border-[#1A3A40] p-1.5 text-center align-middle">{line.description.replace(/\s*·\s*/g," ").trim()}</td>}
              <td className="break-words border border-[#1A3A40] p-1.5 text-center align-middle">{line.sizeBreakdowns?.map(item => item.size).join(", ") || "—"}</td>
              <td className="break-words border border-[#1A3A40] p-2 text-center tabular-nums">{line.quantity}</td>
              <td className="break-words border border-[#1A3A40] p-2 text-center tabular-nums">{(line.unitPriceFils/1000).toFixed(3)}</td>
              <td className="break-words border border-[#1A3A40] p-1.5 text-right align-middle tabular-nums">{(line.totalFils/1000).toFixed(3)}</td>
            </tr>;
          })}</tbody>
          <tfoot>
            {hasRawMaterial ? (
              <tr>
                <td colSpan={totalColumns-3} className="border border-[#1A3A40] p-2 font-bold">TOTAL QTY: {totalQty}</td>
                <td colSpan={2} className="border border-[#1A3A40] p-2 text-right font-bold">ITEMS SUBTOTAL</td>
                <td className="border border-[#1A3A40] p-2 text-right font-bold tabular-nums">{(itemsSubtotalFils/1000).toFixed(3)}</td>
              </tr>
            ) : (
              <>
                <tr>
                  <td colSpan={totalColumns-3} className="border border-[#1A3A40] p-2 font-bold">TOTAL QTY: {totalQty}</td>
                  <td colSpan={2} className="border border-[#1A3A40] p-2 text-right font-bold">GRAND TOTAL</td>
                  <td className="border border-[#1A3A40] p-2 text-right font-bold tabular-nums">{(invoice.totalFils/1000).toFixed(3)}</td>
                </tr>
                <tr><td colSpan={totalColumns} className="break-words border border-[#1A3A40] p-2 text-center font-bold uppercase">{words(invoice.totalFils)}</td></tr>
              </>
            )}
          </tfoot>
         </table>
       </div>

       <div data-invoice-footer>
         {hasRawMaterial&&(
           <div className="mt-2.5 border border-[#1A3A40]">
             <table className="w-full table-fixed border-collapse text-[12px] leading-snug sm:text-[13px]">
               <colgroup><col style={{width:"22%"}}/><col style={{width:"60%"}}/><col style={{width:"18%"}}/></colgroup>
               <thead>
                 <tr className="bg-[#ECF6F5]">
                   <th className="border border-[#1A3A40] p-1.5 text-center align-middle">Raw Material</th>
                   <th className="border border-[#1A3A40] p-1.5 text-left align-middle">Material Details</th>
                   <th className="border border-[#1A3A40] p-1.5 text-right align-middle">Price<br/>(K.D.)</th>
                 </tr>
               </thead>
               <tbody>
                 <tr className="align-middle">
                   <td className="border border-[#1A3A40] p-1 text-center align-middle">
                     {invoice.rawMaterialImagePath
                       ? <img data-invoice-design-image src={resolveMediaUrl(invoice.rawMaterialImagePath)} className="mx-auto h-24 w-full max-w-full object-contain" alt="Raw material"/>
                       : "—"}
                   </td>
                   <td className="whitespace-pre-wrap break-words border border-[#1A3A40] p-2 text-left align-middle font-medium">{rawMaterialDetails || "Raw Material Cost"}</td>
                   <td className="border border-[#1A3A40] p-2 text-right align-middle tabular-nums">{rawMaterialPriceFils !== null ? (rawMaterialPriceFils/1000).toFixed(3) : "—"}</td>
                 </tr>
               </tbody>
               <tfoot>
                 <tr>
                   <td colSpan={2} className="border border-[#1A3A40] p-2 text-right font-bold">GRAND TOTAL (incl. Raw Material)</td>
                   <td className="border border-[#1A3A40] p-2 text-right font-bold tabular-nums">{(invoice.totalFils/1000).toFixed(3)}</td>
                 </tr>
                 <tr>
                   <td colSpan={3} className="break-words border border-[#1A3A40] p-2 text-center font-bold uppercase">{words(invoice.totalFils)}</td>
                 </tr>
               </tfoot>
             </table>
           </div>
         )}
         {invoice.notes&&<div className="mt-3 whitespace-pre-wrap break-words border-t border-[#1A3A40] pt-2 text-sm">{invoice.notes}</div>}
         <div data-invoice-signatures className="mt-6 grid grid-cols-2 gap-8 text-sm text-slate-600"><div className="border-t border-slate-500 pt-2">Receiver's Sign.</div><div className="border-t border-slate-500 pt-2 text-right">Salesman Sign.</div></div>
       </div>
     </article>
   </div>
 </div>;
}
