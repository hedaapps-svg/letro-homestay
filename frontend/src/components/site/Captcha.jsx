import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Captcha = ({ value, onChange, onId, reloadKey }) => {
  const [cap, setCap] = useState(null);

  const load = useCallback(async () => {
    const { data } = await api.get("/captcha");
    setCap(data);
    onId(data.captcha_id);
    onChange("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  return (
    <div className="space-y-2">
      <Label htmlFor="captcha">Type the characters you see</Label>
      <div className="flex items-center gap-3">
        <div className="h-[60px] w-[180px] overflow-hidden rounded-md border border-border bg-secondary">
          {cap?.image && <img src={cap.image} alt="Captcha code" data-testid="captcha-image" className="h-full w-full" />}
        </div>
        <button type="button" onClick={load} aria-label="New captcha" data-testid="captcha-refresh-btn" className="rounded-md p-2 hover:bg-secondary">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>
      <Input id="captcha" data-testid="captcha-input" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" className="max-w-[180px] uppercase tracking-widest" required />
    </div>
  );
};
