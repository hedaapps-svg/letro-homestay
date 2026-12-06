import { useState } from "react";
import { toast } from "sonner";
import { ImagePlus, X, ArrowLeft } from "lucide-react";
import { api, imgUrl, errMsg, fmtDate } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";

const uploadFiles = async (files) => {
  const paths = [];
  for (const f of files) {
    const fd = new FormData();
    fd.append("file", f);
    const { data } = await api.post("/admin/upload", fd);
    paths.push(data.path);
  }
  return paths;
};

const ImagesField = ({ value = [], onChange, single, name }) => {
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setBusy(true);
    try {
      const paths = await uploadFiles(single ? files.slice(0, 1) : files);
      onChange(single ? paths[0] : [...value, ...paths]);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };
  const list = single ? (value ? [value] : []) : value;
  const remove = (i) => onChange(single ? "" : value.filter((_, j) => j !== i));
  const toFront = (i) => onChange([value[i], ...value.filter((_, j) => j !== i)]);
  return (
    <div className="flex flex-wrap gap-2">
      {list.map((p, i) => (
        <div key={p + i} className="group relative h-20 w-24 overflow-hidden rounded-md border border-border bg-secondary">
          <img src={imgUrl(p)} alt="" className="h-full w-full object-cover" />
          <button type="button" aria-label="Remove image" data-testid={`${name}-remove-${i}`} onClick={() => remove(i)} className="absolute right-1 top-1 rounded-full bg-white/90 p-0.5"><X className="h-3.5 w-3.5" /></button>
          {!single && i > 0 && <button type="button" aria-label="Make cover" onClick={() => toFront(i)} className="absolute bottom-1 left-1 rounded-full bg-white/90 p-0.5"><ArrowLeft className="h-3.5 w-3.5" /></button>}
          {!single && i === 0 && <span className="absolute bottom-1 left-1 rounded bg-white/90 px-1 text-[10px]">Cover</span>}
        </div>
      ))}
      {(
        <label className="grid h-20 w-24 cursor-pointer place-items-center rounded-md border-2 border-dashed border-border text-xs text-muted-foreground hover:bg-secondary">
          {busy ? "Uploading..." : <span className="flex flex-col items-center gap-1"><ImagePlus className="h-4 w-4" />{single && list.length ? "Replace" : "Add"}</span>}
          <input type="file" accept="image/*" multiple={!single} className="sr-only" onChange={pick} data-testid={`${name}-upload-input`} />
        </label>
      )}
    </div>
  );
};

const DatesField = ({ value = [], onChange, name }) => {
  const [d, setD] = useState("");
  const add = () => {
    if (d && !value.includes(d)) onChange([...value, d].sort());
    setD("");
  };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input type="date" value={d} onChange={(e) => setD(e.target.value)} className="max-w-[200px]" data-testid={`${name}-date-input`} />
        <Button type="button" variant="outline" onClick={add} data-testid={`${name}-add-date-btn`}>Add date</Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {value.map((x) => (
          <span key={x} className="inline-flex items-center gap-1 rounded-full bg-[#e8f2ed] px-2.5 py-0.5 text-xs tabular-nums text-[#0e3428]">
            {fmtDate(x)}<button type="button" aria-label={`Remove ${x}`} onClick={() => onChange(value.filter((y) => y !== x))}><X className="h-3 w-3" /></button>
          </span>
        ))}
      </div>
    </div>
  );
};

const control = (f, v, set) => {
  const tid = `field-${f.name}`;
  switch (f.type) {
    case "textarea":
      return <Textarea id={tid} rows={f.rows || 3} value={v ?? ""} onChange={(e) => set(e.target.value)} data-testid={tid} />;
    case "number":
      return <Input id={tid} type="number" step="any" value={v ?? ""} onChange={(e) => set(e.target.value === "" ? "" : Number(e.target.value))} data-testid={tid} />;
    case "switch":
      return <div><Switch id={tid} checked={!!v} onCheckedChange={set} data-testid={tid} /></div>;
    case "list":
      return <Textarea id={tid} rows={3} value={(v || []).join("\n")} onChange={(e) => set(e.target.value.split("\n").map((x) => x.trimStart()))} placeholder="One per line" data-testid={tid} />;
    case "csv":
      return <Input id={tid} value={(v || []).join(", ")} onChange={(e) => set(e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} data-testid={tid} />;
    case "images":
      return <ImagesField value={v} onChange={set} name={tid} />;
    case "image":
      return <ImagesField value={v} onChange={set} single name={tid} />;
    case "dates":
      return <DatesField value={v} onChange={set} name={tid} />;
    case "select":
      return (
        <select id={tid} value={v ?? ""} onChange={(e) => set(e.target.value)} data-testid={tid} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm">
          {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    default:
      return <Input id={tid} type={f.type || "text"} value={v ?? ""} onChange={(e) => set(e.target.value)} data-testid={tid} />;
  }
};

export const FieldsForm = ({ fields, value, onChange }) => (
  <div className="grid gap-4 sm:grid-cols-2">
    {fields.map((f) => (
      <div key={f.name} className={`space-y-1.5 ${f.full || ["textarea", "list", "images", "dates"].includes(f.type) ? "sm:col-span-2" : ""}`}>
        <Label htmlFor={`field-${f.name}`}>{f.label}</Label>
        {control(f, value[f.name], (v) => onChange({ ...value, [f.name]: v }))}
        {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
      </div>
    ))}
  </div>
);

export const cleanLists = (fields, value) => {
  const out = { ...value };
  fields.filter((f) => f.type === "list").forEach((f) => { out[f.name] = (out[f.name] || []).map((x) => x.trim()).filter(Boolean); });
  fields.filter((f) => f.type === "number").forEach((f) => { out[f.name] = Number(out[f.name] || 0); });
  return out;
};
