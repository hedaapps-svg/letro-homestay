import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api, errMsg, imgUrl } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { Seo } from "@/components/site/Seo";
import { Captcha } from "@/components/site/Captcha";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const AuthShell = ({ title, sub, children }) => {
  const { settings } = useApp();
  return (
  <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
    <div className="relative hidden lg:block">
      {settings?.auth_image && <img src={imgUrl(settings.auth_image)} alt={settings.name} className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-[#0e3428]/40" />
    </div>
    <div className="flex items-center justify-center px-5 py-14">
      <div className="w-full max-w-md">
        <h1 className="font-display text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-muted-foreground">{sub}</p>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  </div>
  );
};

const Field = ({ id, label, ...props }) => (
  <div className="space-y-1.5">
    <Label htmlFor={id}>{label}</Label>
    <Input id={id} data-testid={`${id}-input`} required {...props} />
  </div>
);

const useAfterAuth = () => {
  const { setAuth } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (data) => {
    setAuth(data.token, data.user);
    navigate(params.get("next") || (data.user.role === "admin" ? "/admin" : "/account"));
  };
};

export function Login() {
  const done = useAfterAuth();
  const [f, setF] = useState({ username: "", password: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      done((await api.post("/auth/login", f)).data);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Welcome back" sub="Sign in to manage your bookings.">
      <Seo title="Sign in" />
      <form onSubmit={submit} className="space-y-4" data-testid="login-form">
        <Field id="login-username" label="Username or email" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} autoComplete="username" />
        <Field id="login-password" label="Password" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" />
        <Button type="submit" className="h-11 w-full" disabled={busy} data-testid="login-submit-btn">{busy ? "Signing in..." : "Sign in"}</Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">New here? <Link to="/register" className="font-medium text-primary hover:underline" data-testid="goto-register-link">Create an account</Link></p>
    </AuthShell>
  );
}

export function Register() {
  const done = useAfterAuth();
  const [f, setF] = useState({ name: "", username: "", email: "", phone: "", password: "" });
  const [captchaId, setCaptchaId] = useState("");
  const [answer, setAnswer] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      done((await api.post("/auth/register", { ...f, captcha_id: captchaId, captcha_answer: answer })).data);
      toast.success("Account created");
    } catch (err) {
      toast.error(errMsg(err));
      setReloadKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Create your account" sub="You need an account to book rooms, treks and meals.">
      <Seo title="Create account" />
      <form onSubmit={submit} className="space-y-4" data-testid="register-form">
        <Field id="reg-name" label="Full name" value={f.name} onChange={set("name")} autoComplete="name" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="reg-username" label="Username" value={f.username} onChange={set("username")} pattern="[a-zA-Z0-9_.]{3,30}" title="3-30 letters, numbers, _ or ." autoComplete="username" />
          <Field id="reg-phone" label="Phone" type="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" />
        </div>
        <Field id="reg-email" label="Email" type="email" value={f.email} onChange={set("email")} autoComplete="email" />
        <Field id="reg-password" label="Password (min 6 characters)" type="password" minLength={6} value={f.password} onChange={set("password")} autoComplete="new-password" />
        <Captcha value={answer} onChange={setAnswer} onId={setCaptchaId} reloadKey={reloadKey} />
        <Button type="submit" className="h-11 w-full" disabled={busy} data-testid="register-submit-btn">{busy ? "Creating..." : "Create account"}</Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">Already have an account? <Link to="/login" className="font-medium text-primary hover:underline" data-testid="goto-login-link">Sign in</Link></p>
    </AuthShell>
  );
}
