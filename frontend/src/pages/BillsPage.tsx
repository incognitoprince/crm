import { useEffect, useState, type ChangeEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { createBill, getBill, getCustomers, getDesigns, getOrder, getOrders, getShops, resolveMediaUrl, updateBill, uploadInvoiceLineImage, uploadInvoiceRawMaterialImage } from "../services/api";
import { ErrorState } from "../components/ErrorState";
import { InvoiceHeader } from "../components/InvoiceHeader";
import { LoadingState } from "../components/LoadingState";
import type { Customer, Design, Order, OrderInvoiceSummary, Shop } from "../types";
import { formatDate, formatKwd } from "../utils/format";

const previewAmountWords=(n:number)=>{
  const ones=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
  const tens=["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
  const under100=(x:number)=>x<20?ones[x]:tens[Math.floor(x/10)]+(x%10?" "+ones[x%10]:"");
  const under1000=(x:number)=>x<100?under100(x):(ones[Math.floor(x/100)]+" hundred"+(x%100?" "+under100(x%100):""));
  if(n===0)return "Zero";
  const dinars=Math.floor(n/1000),fils=n%1000;let out="";
  if(dinars>=1000000)out+=under1000(Math.floor(dinars/1000000))+" million ";
  if(dinars%1000000>=1000)out+=under1000(Math.floor((dinars%1000000)/1000))+" thousand ";
  if(dinars%1000)out+=under1000(dinars%1000)+" ";
  out+="Kuwaiti Dinar";if(fils)out+=" and "+String(fils).padStart(3,"0")+" Fils";
  return out.trim()+" only";
};

const money = (fils: number) => "KWD " + (fils / 1000).toFixed(3);
const fils = (value: string) => Math.round(Number(value || 0) * 1000);
const toLocalDateTime = (value: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const invoiceColumnWidths = (showOrderDate: boolean, showOrderDetails: boolean) => {
  if (showOrderDate && showOrderDetails) return ["13%", "15%", "22%", "11%", "10%", "15%", "14%"];
  if (showOrderDate) return ["15%", "20%", "17%", "12%", "19%", "17%"];
  if (showOrderDetails) return ["15%", "26%", "17%", "12%", "15%", "15%"];
  return ["18%", "22%", "14%", "23%", "23%"];
};

type DraftLine = {
  orderId: string;
  orderNo: string;
  description: string;
  orderDate: string;
  sizeBreakdowns: Array<{ size: string; quantity: string; rate: string }>;
  quantity: string;
  rate: string;
  designId: string;
  imageFile: File | null;
  imagePreview: string;
  imagePath: string;
};

const draftImageGroupKey = (line: DraftLine, fallbackKey: string) =>
  line.orderId ? "order:" + line.orderId + ":image:" + (line.imagePath || line.designId || line.description.trim()) : line.orderNo.trim() ? "order-no:" + line.orderNo.trim().toLowerCase() + ":image:" + (line.imagePath || line.designId || line.description.trim()) : "line:" + fallbackKey;

const createDraftLine = (): DraftLine => ({ orderId:"", orderNo:"", description:"", orderDate:"", sizeBreakdowns:[], quantity:"1", rate:"", designId:"", imageFile:null, imagePreview:"", imagePath:"" });

const buildLinesFromOrder = (order: Order): DraftLine[] => {
  const orderDesigns = order.designs ?? [];
  if (!orderDesigns.length) {
    return [{
      ...createDraftLine(),
      orderId: order.id,
      orderNo: order.orderNo,
      description: order.description,
      quantity: String(order.quantity),
      orderDate: toLocalDateTime(order.orderDate),
      sizeBreakdowns: order.sizeBreakdowns.map(item => ({ size: item.size, quantity: String(item.quantity), rate: "" })),
    }];
  }
  return orderDesigns.map(orderDesign => {
    const imagePath = orderDesign.imagePath ?? orderDesign.design?.imagePath ?? "";
    const assignments = orderDesign.assignments ?? [];
    const sizeRows = assignments.length
      ? Array.from(assignments.reduce((map, assignment) => {
          const key = assignment.size.trim();
          map.set(key, (map.get(key) ?? 0) + assignment.quantity);
          return map;
        }, new Map<string, number>()).entries()).map(([size, quantity]) => ({ size, quantity: String(quantity), rate: "" }))
      : order.sizeBreakdowns.map(item => ({ size: item.size, quantity: String(item.quantity), rate: "" }));
    return {
      ...createDraftLine(),
      orderId: order.id,
      orderNo: order.orderNo,
      description: orderDesign.notes?.trim() || orderDesign.designName?.trim() || orderDesign.design?.name?.trim() || order.description || "",
      orderDate: toLocalDateTime(order.orderDate),
      sizeBreakdowns: sizeRows,
      quantity: String(assignments.reduce((sum, assignment) => sum + assignment.quantity, 0) || order.quantity),
      designId: orderDesign.designId ?? orderDesign.design?.id ?? "",
      imagePath,
      imagePreview: imagePath ? resolveMediaUrl(imagePath) : "",
    };
  });
};

export function BillsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editingInvoiceId = searchParams.get("edit");
  const prefillOrderId = editingInvoiceId ? null : searchParams.get("orderId");
  const [customers,setCustomers]=useState<Customer[]>([]);
  const [shops,setShops]=useState<Shop[]>([]);
  const [designs,setDesigns]=useState<Design[]>([]);
  const [orders,setOrders]=useState<Order[]>([]);
  const [shopId,setShopId]=useState("");
  const [customerId,setCustomerId]=useState("");
  const [invoiceNo,setInvoiceNo]=useState("");
  const [invoiceDate,setInvoiceDate]=useState(new Date().toISOString().slice(0,10));
  const [subject,setSubject]=useState("");
  const [modelNo,setModelNo]=useState("");
  const [notes,setNotes]=useState("");
  const [rawMaterialPrice,setRawMaterialPrice]=useState("");
  const [rawMaterialDetails,setRawMaterialDetails]=useState("");
  const [rawMaterialImageFile,setRawMaterialImageFile]=useState<File|null>(null);
  const [rawMaterialImagePreview,setRawMaterialImagePreview]=useState("");
  const [rawMaterialImagePath,setRawMaterialImagePath]=useState("");
  const [lines,setLines]=useState<DraftLine[]>([createDraftLine()]);
  const [includeOrderDate,setIncludeOrderDate]=useState(false);
  const [activeOrderDropdown,setActiveOrderDropdown]=useState<number|null>(null);
  const [existingOrderAlert,setExistingOrderAlert]=useState<{orderNo:string;invoices:OrderInvoiceSummary[]}|null>(null);
  const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [error,setError]=useState("");

  async function load(){
    setLoading(true);setError("");setExistingOrderAlert(null);
    try{
      const labelFailure=(label:string)=>(error:unknown)=>{
        const detail=error instanceof Error?error.message:"Unknown request error";
        throw new Error(label+": "+detail);
      };
      const [c,s,d,o,existing,prefillDetail]=await Promise.all([
        getCustomers().catch(labelFailure("Loading customers failed")),
        getShops().catch(labelFailure("Loading shops failed")),
        getDesigns().catch(labelFailure("Loading Design Library failed")),
        getOrders().catch(labelFailure("Loading orders failed")),
        editingInvoiceId ? getBill(editingInvoiceId).catch(labelFailure("Loading invoice for editing failed")) : Promise.resolve(null),
        prefillOrderId ? getOrder(prefillOrderId).catch(()=>null) : Promise.resolve(null),
      ]);
      setCustomers(c.data);setShops(s.data);setDesigns(d.data);setOrders(o.data);
      if(existing){
        const invoice=existing.data;
        setShopId(invoice.shopId);setCustomerId(invoice.customerId);setInvoiceNo(invoice.invoiceNo);setInvoiceDate(new Date(invoice.issuedAt).toISOString().slice(0,10));setSubject(invoice.subject??"");setModelNo(invoice.modelNo??"");setNotes(invoice.notes??"");setIncludeOrderDate(invoice.lines.some(line=>Boolean(line.orderDate)));
        setRawMaterialPrice(invoice.rawMaterialPriceFils && invoice.rawMaterialPriceFils > 0 ? (invoice.rawMaterialPriceFils/1000).toFixed(3) : "");
        setRawMaterialDetails(invoice.rawMaterialDetails??"");
        setRawMaterialImageFile(null);
        setRawMaterialImagePath(invoice.rawMaterialImagePath??"");
        setRawMaterialImagePreview(invoice.rawMaterialImagePath?resolveMediaUrl(invoice.rawMaterialImagePath):"");
        setLines(invoice.lines.map(line=>({
          orderId:line.orderId??"",orderNo:line.orderNo??"",description:line.description.replace(/\s*·\s*/g," ").trim(),orderDate:toLocalDateTime(line.orderDate??""),
          sizeBreakdowns:line.sizeBreakdowns?.map(item=>({size:item.size,quantity:String(item.quantity),rate:(line.unitPriceFils/1000).toFixed(3)}))??[],
          quantity:String(line.quantity),rate:(line.unitPriceFils/1000).toFixed(3),designId:"",imageFile:null,
          imagePreview:line.imagePath?resolveMediaUrl(line.imagePath):"",imagePath:line.imagePath??"",
        })));
      }else if(prefillOrderId){
        const prefillOrder=o.data.find(item=>item.id===prefillOrderId);
        if(prefillOrder && prefillOrder.status==="CANCELLED"){
          setError("Cancelled orders cannot be billed.");
          if(s.data[0])setShopId(current=>current||s.data[0].id);
        }else if(prefillOrder){
          const validShopId=prefillOrder.shop?.id && s.data.some(shop=>shop.id===prefillOrder.shop?.id) ? prefillOrder.shop.id : s.data[0]?.id??"";
          setShopId(validShopId);
          setCustomerId(prefillOrder.customer.id);
          setLines(buildLinesFromOrder(prefillOrder));
          const linked=prefillDetail?.data.linkedInvoices??[];
          if(linked.length>0){
            setExistingOrderAlert({orderNo:prefillOrder.orderNo,invoices:linked});
          }
        }else if(s.data[0]){
          setShopId(current=>current||s.data[0].id);
        }
      }else if(s.data[0]){
        setShopId(current=>current||s.data[0].id);
      }
    }catch(e){setError(e instanceof Error?e.message:"Unable to load billing data");}finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[editingInvoiceId,prefillOrderId]);
  const itemsSubtotal=lines.reduce((sum,l)=>sum+(l.orderId&&l.sizeBreakdowns.length?l.sizeBreakdowns.reduce((part,row)=>part+(Number(row.quantity||0)*fils(row.rate)),0):Number(l.quantity||0)*fils(l.rate)),0);
  const rawMaterialFils=rawMaterialPrice.trim()!==""&&Number.isFinite(Number(rawMaterialPrice))&&Number(rawMaterialPrice)>0?fils(rawMaterialPrice):0;
  const hasRawMaterial=Boolean(rawMaterialImagePreview || rawMaterialDetails.trim() || rawMaterialFils > 0);
  const total=itemsSubtotal+rawMaterialFils;

  function chooseRawMaterialFile(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0]??null;
    if(!file)return;
    const preview=URL.createObjectURL(file);
    setRawMaterialImagePreview(current=>{if(current.startsWith("blob:"))URL.revokeObjectURL(current);return preview;});
    setRawMaterialImageFile(file);
    event.target.value="";
  }
  function removeRawMaterialImage(){
    setRawMaterialImagePreview(current=>{if(current.startsWith("blob:"))URL.revokeObjectURL(current);return "";});
    setRawMaterialImageFile(null);
    setRawMaterialImagePath("");
  }

  function updateLine(index:number,key: keyof DraftLine,value:DraftLine[keyof DraftLine]){
    setLines(current=>current.map((line,i)=>i===index?{...line,[key]:value}:line));
  }
  function selectOrder(index:number,orderId:string){
    const order=orders.find(item=>item.id===orderId);
    if(!order)return;
    const sections=buildLinesFromOrder(order);
    setLines(current=>[...current.slice(0,index),...sections,...current.slice(index+1)]);
    setActiveOrderDropdown(null);
  }
  function updateSizeBreakdown(index:number,rowIndex:number,key:"size"|"quantity"|"rate",value:string){
    setLines(current=>current.map((line,i)=>i===index?{...line,sizeBreakdowns:line.sizeBreakdowns.map((row,j)=>j===rowIndex?{...row,[key]:value}:row)}:line));
  }
  function selectDesign(index:number,designId:string){
    const design=designs.find(d=>d.id===designId);
    setLines(current=>current.map((line,i)=>i===index?{...line,designId,imageFile:null,imagePreview:design?.imagePath??""}:line));
  }
  function chooseFile(index:number,event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0]??null;
    if(!file)return;
    const preview=URL.createObjectURL(file);
    setLines(current=>current.map((line,i)=>{
      if(i!==index)return line;
      if(line.imagePreview.startsWith("blob:"))URL.revokeObjectURL(line.imagePreview);
      return {...line,designId:"",imageFile:file,imagePreview:preview,imagePath:""};
    }));
  }
  function addLine(){setLines(current=>[...current,createDraftLine()]);}
  function removeLine(index:number){
    setLines(current=>{const line=current[index];if(line?.imagePreview.startsWith("blob:"))URL.revokeObjectURL(line.imagePreview);return current.filter((_,i)=>i!==index);});
  }

  async function save(){
    setSaving(true);setError("");
    let failedStep=editingInvoiceId?"Validating invoice before update":"Validating invoice before creation";
    try{
      if(!shopId||!customerId)throw new Error("Select a shop and customer.");
      if(lines.some(l=>l.orderId && !orders.some(o=>o.id===l.orderId && o.customer.id===customerId))) throw new Error("Selected orders must belong to the chosen customer.");
      if(rawMaterialPrice.trim()!==""&&(!Number.isFinite(Number(rawMaterialPrice))||Number(rawMaterialPrice)<0)) throw new Error("Enter a valid raw material price.");
      for (const line of lines) {
        if (line.orderId && line.sizeBreakdowns.length) {
          const incomplete = line.sizeBreakdowns.find(row => !row.size.trim() || Number(row.quantity) < 1 || row.rate.trim() === "" || !Number.isFinite(Number(row.rate)) || Number(row.rate) < 0);
          if (incomplete) throw new Error("Enter a size, quantity and rate for every size row before saving.");
        } else if (!line.orderNo.trim() && !line.description.trim()) {
          throw new Error("Enter an order number or description for each invoice item.");
        } else if (Number(line.quantity) < 1 || line.rate.trim() === "" || !Number.isFinite(Number(line.rate)) || Number(line.rate) < 0) {
          throw new Error("Enter a valid quantity and rate for each invoice item.");
        }
      }
      const valid=lines.filter(l=>l.orderId && l.sizeBreakdowns.length ? l.sizeBreakdowns.length > 0 : Number(l.quantity)>0 && l.rate.trim()!=="");
      if(!valid.length)throw new Error("Add at least one bill item.");
      const payload={
        invoiceNo:invoiceNo||undefined,
        issuedAt:invoiceDate?new Date(invoiceDate+"T12:00:00").toISOString():undefined,
        shopId,customerId,subject:subject||undefined,modelNo:modelNo||undefined,notes:notes||undefined,
        rawMaterialImagePath:rawMaterialImageFile?undefined:(rawMaterialImagePath||null),
        rawMaterialDetails:rawMaterialDetails.trim()||null,
        rawMaterialPriceFils:rawMaterialFils>0?rawMaterialFils:null,
        lines:valid.flatMap(l=>{
          const imagePath=l.imageFile?undefined:designs.find(d=>d.id===l.designId)?.imagePath||l.imagePath||undefined;
          const sizes=l.sizeBreakdowns.filter(row=>row.size.trim()&&Number(row.quantity)>0);
          if(l.orderId&&sizes.length)return sizes.map(row=>({orderId:l.orderId,orderNo:l.orderNo.trim()||undefined,orderDate:includeOrderDate?((l.orderDate||toLocalDateTime(orders.find(order=>order.id===l.orderId)?.orderDate??""))?new Date(l.orderDate||toLocalDateTime(orders.find(order=>order.id===l.orderId)?.orderDate??"")).toISOString():null):null,imagePath,description:l.description.trim(),sizeBreakdowns:[{size:row.size.trim(),quantity:Number(row.quantity)}],quantity:Number(row.quantity),unitPriceFils:fils(row.rate)}));
          return [{orderId:l.orderId||undefined,orderNo:l.orderNo.trim()||undefined,orderDate:includeOrderDate?((l.orderDate||toLocalDateTime(orders.find(order=>order.id===l.orderId)?.orderDate??""))?new Date(l.orderDate||toLocalDateTime(orders.find(order=>order.id===l.orderId)?.orderDate??"")).toISOString():null):null,imagePath,description:l.description.trim(),quantity:Number(l.quantity),unitPriceFils:fils(l.rate)}];
        }),
      };
      failedStep=editingInvoiceId?"Updating invoice via PATCH /api/bills/:id":"Creating invoice via POST /api/bills";
      const result=editingInvoiceId?await updateBill(editingInvoiceId,payload):await createBill(payload);
      let resultLineIndex = 0;
      for (const line of valid) {
        const generatedCount = line.orderId && line.sizeBreakdowns.length ? line.sizeBreakdowns.length : 1;
        const file = line.imageFile;
        if (file && result.data.lines[resultLineIndex]) {
          failedStep="Uploading image for invoice line "+(resultLineIndex+1);
          await uploadInvoiceLineImage(result.data.id, result.data.lines[resultLineIndex].id, file);
        }
        resultLineIndex += generatedCount;
      }
      if (rawMaterialImageFile) {
        failedStep="Uploading raw material image";
        await uploadInvoiceRawMaterialImage(result.data.id, rawMaterialImageFile);
      }
      navigate("/bills/"+result.data.id);
    }catch(e){
      const detail=e instanceof Error?e.message:"Unknown error";
      console.error("[BillsPage] "+failedStep, e);
      setError(failedStep+": "+detail);
    }finally{setSaving(false);}
  }

  if(loading)return <LoadingState label="Loading billing workspace…"/>;

  return <div className="w-full min-w-0 space-y-4 px-0 sm:space-y-5">
    <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-medium uppercase tracking-[0.18em] text-slate-500">Invoices</p><h3 className="mt-1 text-2xl font-semibold text-navy-900">{editingInvoiceId?"Edit Invoice":"Bills / Invoices"}</h3><p className="mt-1 text-sm text-slate-600">{editingInvoiceId?"Update any invoice detail, line item, quantity, rate or image.":"Select one order, then enter a separate quantity and rate for each size. Add another item only when billing a different order or garment."}</p></div>
      <Link to="/bills" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-navy-900">Back to Invoices</Link>
    </section>
    {error&&<ErrorState message={error}/>}
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <section className="space-y-5">
        {existingOrderAlert && existingOrderAlert.invoices.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-[#F8F2E8]/80 p-4 text-sm text-[#5C4422] shadow-sm"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#8D6531]" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <p>
                  <span className="font-semibold text-[#132A2E]">Heads up:</span> Order{" "}
                  <span className="font-semibold tabular-nums">{existingOrderAlert.orderNo}</span>{" "}
                  already has{" "}
                  <span className="font-semibold">
                    {existingOrderAlert.invoices.length}{" "}
                    {existingOrderAlert.invoices.length === 1 ? "invoice" : "invoices"}
                  </span>
                  :
                </p>
                <div className="flex flex-wrap gap-2">
                  {existingOrderAlert.invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-[#D8C7AE] bg-white px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-[#132A2E] tabular-nums">
                        {inv.invoiceNo}
                      </span>
                      <span className="text-[#64787B] tabular-nums">
                        · {formatDate(inv.issuedAt)} · {formatKwd(inv.totalFils)}
                      </span>
                      <span className="text-[#D6CEC1]">—</span>
                      <Link
                        to={`/bills/${inv.id}`}
                        className="font-semibold text-[#0F766E] hover:underline"
                      >
                        Open
                      </Link>
                      <span className="text-[#D6CEC1]">|</span>
                      <Link
                        to={`/bills?edit=${inv.id}`}
                        className="font-semibold text-[#8D6531] hover:underline"
                      >
                        Edit
                      </Link>
                    </div>
                  ))}
                </div>
                <p className="text-xs italic text-[#735A36]">
                  You can still create a new invoice below if you&apos;re billing separately.
                </p>
              </div>
            </div>
          </div>
        )}
        <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
          <div className="border-b border-slate-100 pb-4"><h4 className="font-semibold text-navy-900">Bill Information</h4><p className="mt-1 text-xs text-slate-500">Shop header information is automatically used from the selected shop profile. All optional shop header fields remain optional.</p></div>
          <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-4">
            <label className="text-sm font-medium text-slate-700">Invoice No.<input value={invoiceNo} onChange={e=>setInvoiceNo(e.target.value)} placeholder="Auto if blank" className="mt-1.5 h-11 w-full px-3"/></label>
            <label className="text-sm font-medium text-slate-700">Invoice Date<input type="date" value={invoiceDate} onChange={e=>setInvoiceDate(e.target.value)} className="mt-1.5 h-11 w-full px-3"/></label>
            <label className="text-sm font-medium text-slate-700">Shop<select value={shopId} onChange={e=>setShopId(e.target.value)} className="mt-1.5 h-11 w-full px-3"><option value="">Select shop…</option>{shops.map(s=><option key={s.id} value={s.id}>{s.name} · {s.area}</option>)}</select></label>
            <label className="text-sm font-medium text-slate-700">Customer<select value={customerId} onChange={e=>{setCustomerId(e.target.value);setLines(current=>current.map(line=>({...line,orderId:"",orderNo:"",orderDate:""})));}} className="mt-1.5 h-11 w-full px-3"><option value="">Select customer…</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}{c.phone?.trim() && c.phone.trim().toLowerCase() !== "not provided" ? ` · ${c.phone}` : ""}</option>)}</select></label>
            <label className="text-sm font-medium text-slate-700">Subject<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="e.g. Bill of Model No: 20" className="mt-1.5 h-11 w-full px-3"/></label>
            <label className="text-sm font-medium text-slate-700">Model No.<input value={modelNo} onChange={e=>setModelNo(e.target.value)} placeholder="Optional model number" className="mt-1.5 h-11 w-full px-3"/></label>
          </div>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-end sm:justify-between"><div><h4 className="font-semibold text-navy-900">Bill Items</h4><p className="mt-1 text-xs text-slate-500">Select an existing customer order or enter a legacy order number. Choose an image from Design Library or upload one for each row.</p><label className="mt-3 inline-flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700"><input type="checkbox" checked={includeOrderDate} onChange={event=>setIncludeOrderDate(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"/><span><span className="block font-semibold">Include Order Date &amp; Time</span><span className="mt-0.5 block font-normal text-slate-500">Fetch the date and time from the selected Order No. and show it on the invoice.</span></span></label></div><button type="button" onClick={addLine} className="self-start rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white sm:self-auto">+ Add item</button></div>
          <div className="mt-4 space-y-4">
            {lines.map((line,i)=><div key={i} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">{i+1}</span><div><p className="text-sm font-semibold text-slate-800">Invoice item {i+1}</p><p className="text-[11px] text-slate-500">{line.orderId?"Existing order selected":line.orderNo.trim()?"Manual order number":"Choose an order or enter a number"}</p></div></div>
                {lines.length>1&&<button type="button" onClick={()=>removeLine(i)} className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50">Remove item</button>}
              </div>
              <div className="space-y-4 p-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Order number</label>
                  <div className="relative mt-1.5">
                    <input value={line.orderNo} onFocus={()=>setActiveOrderDropdown(i)} onChange={e=>{const value=e.target.value;setActiveOrderDropdown(i);const match=orders.find(o=>o.customer.id===customerId&&o.orderNo.toLowerCase()===value.trim().toLowerCase());if(match)selectOrder(i,match.id);else{updateLine(i,"orderNo",value);updateLine(i,"orderId","");updateLine(i,"orderDate","");updateLine(i,"sizeBreakdowns",[]);}}} placeholder="Choose an existing order or type an order number" className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"/>
                    {activeOrderDropdown===i&&customerId&&<div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto overscroll-contain rounded-lg border border-slate-700 bg-slate-900 py-1 text-white shadow-xl" role="listbox" aria-label="Customer orders">
                      {orders.filter(o=>o.customer.id===customerId&&o.status!=="CANCELLED"&&(!line.orderNo.trim()||o.orderNo.toLowerCase().includes(line.orderNo.trim().toLowerCase()))).sort((a,b)=>new Date(b.orderDate).getTime()-new Date(a.orderDate).getTime()).map(o=><button key={o.id} type="button" role="option" aria-selected={line.orderId===o.id} onMouseDown={event=>event.preventDefault()} onClick={()=>{selectOrder(i,o.id);setActiveOrderDropdown(null);}} className="block w-full border-b border-slate-700 px-3 py-2 text-left last:border-0 hover:bg-slate-700"><span className="block text-sm font-semibold">{o.orderNo}</span><span className="block text-xs text-slate-300">{o.garment} · {new Date(o.orderDate).toLocaleDateString()}</span></button>)}
                      {orders.filter(o=>o.customer.id===customerId&&o.status!=="CANCELLED"&&(!line.orderNo.trim()||o.orderNo.toLowerCase().includes(line.orderNo.trim().toLowerCase()))).length===0&&<p className="px-3 py-3 text-xs text-slate-300">No matching orders. You can type a legacy order number.</p>}
                    </div>}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{customerId?"Choose from this customer's orders, or type a legacy order number.":"Select a customer above to see their existing orders."}</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">Design image
                    <select value={line.designId} onChange={e=>selectDesign(i,e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"><option value="">No design selected</option>{designs.filter(d=>d.active&&(!d.customerId||d.customerId===customerId)).map(d=><option key={d.id} value={d.id}>{d.designNo} · {d.name}</option>)}</select>
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">Order Details (optional)
                    <input value={line.description} onChange={e=>updateLine(i,"description",e.target.value)} placeholder="Leave blank to hide this column" className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal"/>
                  </label>

                </div>
                <label className="block text-xs font-semibold text-slate-700">Or upload an image
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>chooseFile(i,e)} className="mt-1.5 block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2 text-xs font-normal file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700"/>
                </label>
                {line.imagePreview&&<div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2"><img src={line.imagePreview} className="h-14 w-14 rounded-md bg-white object-contain" alt="Invoice item design"/><span className="text-xs text-slate-600">{line.imageFile?.name??"Selected Design Library image"}</span></div>}
                {line.orderId ? <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 sm:p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold text-slate-800">Size-wise billing</p><p className="mt-0.5 text-xs text-slate-500">Set a separate quantity and rate for every size in this order.</p></div><button type="button" onClick={()=>setLines(current=>current.map((item,j)=>j===i?{...item,sizeBreakdowns:[...item.sizeBreakdowns,{size:"",quantity:"",rate:""}]}:item))} className="rounded-md border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">+ Add size</button></div>
                  <div className="hidden grid-cols-[minmax(0,1fr)_minmax(70px,.55fr)_minmax(100px,.75fr)_68px] gap-2 px-1 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:grid"><span>Size</span><span>Quantity</span><span>Rate (K.D.)</span><span></span></div>
                  {line.sizeBreakdowns.length===0&&<p className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">No sizes found on this order. Use Add size to enter one.</p>}
                  <div className="space-y-2">
                    {line.sizeBreakdowns.map((row,j)=><div key={j} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-white p-2 sm:grid-cols-[minmax(0,1fr)_minmax(70px,.55fr)_minmax(100px,.75fr)_68px] sm:items-center sm:border-0 sm:bg-transparent sm:p-0">
                      <label className="col-span-2 text-[11px] font-medium text-slate-500 sm:col-span-1 sm:text-transparent"><span className="sm:hidden">Size</span><input value={row.size} onChange={e=>updateSizeBreakdown(i,j,"size",e.target.value)} placeholder="e.g. 1yr" aria-label="Size" className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-800 sm:mt-0"/></label>
                      <label className="text-[11px] font-medium text-slate-500 sm:text-transparent"><span className="sm:hidden">Quantity</span><input type="number" min="1" value={row.quantity} onChange={e=>updateSizeBreakdown(i,j,"quantity",e.target.value)} placeholder="Qty" aria-label="Quantity" className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-800 sm:mt-0"/></label>
                      <label className="text-[11px] font-medium text-slate-500 sm:text-transparent"><span className="sm:hidden">Rate (K.D.)</span><input type="number" min="0" step="0.001" value={row.rate} onChange={e=>updateSizeBreakdown(i,j,"rate",e.target.value)} placeholder="0.000" aria-label="Rate in K.D." className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-800 sm:mt-0"/></label>
                      <button type="button" aria-label="Remove size" onClick={()=>setLines(current=>current.map((item,k)=>k===i?{...item,sizeBreakdowns:item.sizeBreakdowns.filter((_,n)=>n!==j)}:item))} className="col-span-2 justify-self-end whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 sm:col-span-1 sm:justify-self-end">Remove</button>
                    </div>)}
                  </div>
                  <div className="mt-3 flex justify-end border-t border-blue-100 pt-3 text-sm font-semibold text-slate-800">Order subtotal: {money(line.sizeBreakdowns.reduce((sum,row)=>sum+Number(row.quantity||0)*fils(row.rate),0))}</div>
                </div> : <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                  <p className="mb-3 text-sm font-semibold text-slate-800">Manual invoice item</p><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-slate-700">Quantity<input type="number" min="1" value={line.quantity} onChange={e=>updateLine(i,"quantity",e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"/></label>
                    <label className="block text-xs font-semibold text-slate-700">Rate (K.D.)<input type="number" min="0" step="0.001" value={line.rate} onChange={e=>updateLine(i,"rate",e.target.value)} placeholder="0.000" className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"/></label>
                  </div>
                  <div className="mt-3 flex justify-end border-t border-slate-200 pt-3 text-sm font-semibold text-slate-800">Item subtotal: {money(Number(line.quantity||0)*fils(line.rate))}</div>
                </div>}
              </div>
            </div>)}
          </div>
          <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
            <div className="w-full max-w-xs">
              {hasRawMaterial ? (
                <div className="flex justify-between text-base font-semibold text-slate-800"><span>Items Subtotal</span><span>{money(itemsSubtotal)}</span></div>
              ) : (
                <>
                  <div className="flex justify-between text-lg font-bold text-navy-900"><span>Grand Total</span><span>{money(total)}</span></div>
                  <p className="mt-1 text-right text-xs text-slate-500">Amount in words will appear on the printed bill.</p>
                </>
              )}
            </div>
          </div>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="border-b border-slate-100 pb-4">
            <h4 className="font-semibold text-navy-900">Raw Material</h4>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Raw Material Image (optional)
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseRawMaterialFile} className="mt-1.5 block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2 text-xs font-normal file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700"/>
              </label>
              {rawMaterialImagePreview&&(
                <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <img src={rawMaterialImagePreview} className="h-14 w-14 shrink-0 rounded-md bg-white object-contain" alt="Raw material preview"/>
                    <span className="truncate text-xs text-slate-600">{rawMaterialImageFile?.name??"Current raw material image"}</span>
                  </div>
                  <button type="button" onClick={removeRawMaterialImage} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50">Remove</button>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Raw Material Price (K.D.)
                <input type="number" min="0" step="0.001" value={rawMaterialPrice} onChange={e=>setRawMaterialPrice(e.target.value)} placeholder="0.000" className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal"/>
              </label>
              <p className="mt-1 text-[11px] text-slate-500">Leave blank if no raw material cost applies.</p>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Material Details (optional)
                <textarea value={rawMaterialDetails} onChange={e=>setRawMaterialDetails(e.target.value)} rows={2} maxLength={500} placeholder="Enter material details (e.g. fabric type, meters, lace/trim notes…)" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm font-normal"/>
              </label>
            </div>
          </div>
          {hasRawMaterial&&(
            <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
              <div className="w-full max-w-xs space-y-1.5">
                <div className="flex justify-between text-sm text-slate-600"><span>Items Subtotal</span><span>{money(itemsSubtotal)}</span></div>
                <div className="flex justify-between text-sm text-slate-600"><span>Raw Material Cost</span><span>{rawMaterialFils > 0 ? money(rawMaterialFils) : "—"}</span></div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-bold text-navy-900"><span>Grand Total</span><span>{money(total)}</span></div>
                <p className="text-right text-xs text-slate-500">Includes raw material cost. Amount in words will appear on the printed bill.</p>
              </div>
            </div>
          )}
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><label className="text-sm font-medium text-slate-700">Notes / Terms<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={4} placeholder="Optional terms, payment instructions or notes…" className="mt-1.5 w-full p-3"/></label></article>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={()=>navigate(editingInvoiceId?"/bills/"+editingInvoiceId:"/orders")} className="w-full rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium sm:w-auto sm:py-2.5">Cancel</button><button type="button" disabled={saving} onClick={()=>void save()} className="w-full rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto sm:py-2.5">{saving?(editingInvoiceId?"Updating…":"Creating…"):(editingInvoiceId?"Update Invoice":"Create Bill")}</button></div>
      </section>

      <aside className="xl:sticky xl:top-[84px] xl:max-h-[calc(100vh-100px)] xl:self-start xl:overflow-y-auto xl:pr-1">
        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2 shadow-sm sm:p-3">
          <div className="mb-3 flex items-center justify-between px-2"><div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Live preview</p><p className="text-sm font-semibold text-navy-900">Customer bill</p></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">{editingInvoiceId?"Editing":"Draft"}</span></div>
          <div className="invoice-paper min-w-0 overflow-hidden bg-white p-2.5 text-[12px] text-slate-900 shadow-sm sm:p-4">
            {(()=>{const shop=shops.find(s=>s.id===shopId);const customer=customers.find(c=>c.id===customerId);const previewRows=lines.flatMap((l,i)=>l.orderId&&l.sizeBreakdowns.length?l.sizeBreakdowns.filter(row=>row.size.trim()&&Number(row.quantity)>0).map((row,j)=>({key:i+"-"+j,line:l,size:row.size,quantity:Number(row.quantity),rate:Number(row.rate||0),total:Number(row.quantity||0)*Number(row.rate||0)})):Number(l.quantity)>0?[{key:String(i),line:l,size:"—",quantity:Number(l.quantity),rate:Number(l.rate||0),total:Number(l.quantity||0)*Number(l.rate||0)}]:[]);const showOrderDate=includeOrderDate&&previewRows.some(row=>Boolean(row.line.orderDate||orders.find(order=>order.id===row.line.orderId)?.orderDate));const showOrderDetails=previewRows.some(row=>Boolean(row.line.description.trim()));const columnWidths=invoiceColumnWidths(showOrderDate,showOrderDetails);const totalColumns=5+(showOrderDate?1:0)+(showOrderDetails?1:0);return <>
              <InvoiceHeader shop={shop}/>
              <div className="py-2 text-center"><h1 className="text-xl font-bold underline">INVOICE</h1></div>
              <div className="grid gap-3 border-y border-slate-700 py-2 text-sm sm:grid-cols-2">
                <div><p className="font-bold">Bill To</p><p>{customer?.name||"Customer"}</p>{subject&&<p className="text-xs">Subject: {subject}</p>}{customer?.phone?.trim()&&customer.phone.trim().toLowerCase()!=="not provided"&&<p>Phone: {customer.phone}</p>}{customer?.address?.trim()&&customer.address.trim().toLowerCase()!=="not provided"&&<p className="break-words">{customer.address}</p>}</div>
                <div className="sm:text-right"><p>Invoice Date: {invoiceDate?new Date(invoiceDate+"T12:00:00").toLocaleDateString("en-GB"):"—"}</p><p>Invoice No: {invoiceNo||"Auto"}</p>{modelNo&&<p>Model No: {modelNo}</p>}</div>
              </div>
              <div className="mt-2 overflow-x-auto border border-slate-700">
                <table className="w-full table-fixed border-collapse text-[12px] leading-snug 2xl:text-[13px]">
                  <colgroup>{columnWidths.map((width,index)=><col key={index} style={{width}}/>)}</colgroup>
                  <thead><tr className="bg-slate-50">
                    <th className="break-words border border-slate-700 p-1.5 align-middle">Image</th>
                    {showOrderDate&&<th className="break-words border border-slate-700 p-1.5 align-middle">Order Date &amp; Time</th>}
                    {showOrderDetails&&<th className="break-words border border-slate-700 p-1.5 align-middle">Order Details</th>}
                    <th className="break-words border border-slate-700 p-1.5 align-middle">Size</th>
                    <th className="break-words border border-slate-700 p-1.5 align-middle">Quantity</th>
                    <th className="break-words border border-slate-700 p-1.5 align-middle">Rate Per Piece<br/>(K.D.)</th>
                    <th className="break-words border border-slate-700 p-1.5 align-middle">Total</th>
                  </tr></thead>
                  <tbody>{previewRows.map((row,index)=>{
                    const groupKey=draftImageGroupKey(row.line,row.key);
                    const firstImageRow=index===0||draftImageGroupKey(previewRows[index-1].line,previewRows[index-1].key)!==groupKey;
                    const nextGroupOffset=firstImageRow?previewRows.slice(index).findIndex((item,offset)=>offset>0&&draftImageGroupKey(item.line,item.key)!==groupKey):0;
                    const rowSpan=firstImageRow?(nextGroupOffset===-1?previewRows.length-index:nextGroupOffset):1;
                    const groupImage=firstImageRow?previewRows.slice(index,index+rowSpan).find(item=>item.line.imagePreview)?.line.imagePreview:"";
                    const orderDate=row.line.orderDate||toLocalDateTime(orders.find(order=>order.id===row.line.orderId)?.orderDate??"");
                    return <tr key={row.key} className="align-middle">
                      {firstImageRow&&<td rowSpan={rowSpan} className="border border-slate-700 p-1 text-center align-middle">{groupImage?<img src={groupImage} className="mx-auto h-28 w-full max-w-full object-contain" alt="Design"/>:"—"}</td>}
                      {showOrderDate&&<td className="break-words border border-slate-700 p-1 text-center text-[11px] align-middle 2xl:p-1.5 2xl:text-[12px]">{orderDate?new Date(orderDate).toLocaleString("en-GB"):"—"}</td>}
                      {showOrderDetails&&firstImageRow&&<td rowSpan={rowSpan} className="break-words border border-slate-700 p-1.5 text-center align-middle">{row.line.description.replace(/\s*·\s*/g," ").trim()}</td>}
                      <td className="break-words border border-slate-700 p-1 text-center align-middle 2xl:p-1.5">{row.size}</td>
                      <td className="break-words border border-slate-700 p-1 text-center align-middle 2xl:p-1.5">{row.quantity}</td>
                      <td className="break-words border border-slate-700 p-1 text-center align-middle tabular-nums 2xl:p-1.5">{row.rate.toFixed(3)}</td>
                      <td className="break-words border border-slate-700 p-1.5 text-right align-middle tabular-nums">{row.total.toFixed(3)}</td>
                    </tr>;
                  })}</tbody>
                  <tfoot>
                    {hasRawMaterial ? (
                      <tr><td colSpan={totalColumns-3} className="border border-slate-700 p-2 font-bold">TOTAL QTY: {previewRows.reduce((sum,row)=>sum+row.quantity,0)}</td><td colSpan={2} className="border border-slate-700 p-2 text-right font-bold">ITEMS SUBTOTAL</td><td className="border border-slate-700 p-2 text-right font-bold tabular-nums">{(itemsSubtotal/1000).toFixed(3)}</td></tr>
                    ) : (
                      <>
                        <tr><td colSpan={totalColumns-3} className="border border-slate-700 p-2 font-bold">TOTAL QTY: {previewRows.reduce((sum,row)=>sum+row.quantity,0)}</td><td colSpan={2} className="border border-slate-700 p-2 text-right font-bold">GRAND TOTAL</td><td className="border border-slate-700 p-2 text-right font-bold tabular-nums">{(total/1000).toFixed(3)}</td></tr>
                        <tr><td colSpan={totalColumns} className="break-words border border-slate-700 p-2 text-center font-bold uppercase">{previewAmountWords(Math.round(total))}</td></tr>
                      </>
                    )}
                  </tfoot>
                </table>
              </div>
              {hasRawMaterial&&(
                <div className="mt-2 border border-slate-700">
                  <table className="w-full table-fixed border-collapse text-[12px] leading-snug 2xl:text-[13px]">
                    <colgroup><col style={{width:"22%"}}/><col style={{width:"60%"}}/><col style={{width:"18%"}}/></colgroup>
                    <thead>
                      <tr className="bg-slate-50">
                        <th className="border border-slate-700 p-1.5 text-center align-middle">Raw Material</th>
                        <th className="border border-slate-700 p-1.5 text-left align-middle">Material Details</th>
                        <th className="border border-slate-700 p-1.5 text-right align-middle">Price<br/>(K.D.)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="align-middle">
                        <td className="border border-slate-700 p-1 text-center align-middle">
                          {rawMaterialImagePreview
                            ? <img src={rawMaterialImagePreview} className="mx-auto h-24 w-full max-w-full object-contain" alt="Raw material"/>
                            : "—"}
                        </td>
                        <td className="whitespace-pre-wrap break-words border border-slate-700 p-2 text-left align-middle font-medium">{rawMaterialDetails.trim() || "Raw Material Cost"}</td>
                        <td className="border border-slate-700 p-2 text-right align-middle tabular-nums">{rawMaterialFils > 0 ? (rawMaterialFils/1000).toFixed(3) : "—"}</td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr><td colSpan={2} className="border border-slate-700 p-2 text-right font-bold">GRAND TOTAL (incl. Raw Material)</td><td className="border border-slate-700 p-2 text-right font-bold tabular-nums">{(total/1000).toFixed(3)}</td></tr>
                      <tr><td colSpan={3} className="break-words border border-slate-700 p-2 text-center font-bold uppercase">{previewAmountWords(Math.round(total))}</td></tr>
                    </tfoot>
                  </table>
                </div>
              )}
              {notes&&<div className="mt-3 whitespace-pre-wrap break-words border-t border-slate-700 pt-2 text-sm">{notes}</div>}
              <div className="mt-6 grid grid-cols-2 gap-8 text-sm"><div className="border-t border-slate-500 pt-2">Receiver's Sign.</div><div className="border-t border-slate-500 pt-2 text-right">Salesman Sign.</div></div>
            </>})()}
          </div>
        </div>
      </aside>
    </div>
  </div>;
}
