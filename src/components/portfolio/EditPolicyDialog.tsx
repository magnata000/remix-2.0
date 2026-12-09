import { localYmd, parseDue } from "@/lib/daily/dateUtils";
import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CalendarIcon } from "lucide-react";
import { cn, parseMoneyInput, formatBRLDecimal } from "@/lib/utils";
import { annivToISO, isoToDdmm } from "@/lib/portfolio/healthAnniversary";
import { netPremiumError, policyCommissionPreview } from "@/lib/portfolio/policyPremium";

import {
  formatBRL,
  formatDateShort,
  type Beneficiary,
  type Branch,
  type Insurer,
  type Policy,
  type PolicyStatus,
} from "@/lib/mock/data";
import { usePolicies } from "@/lib/portfolio/policyStore";
import { useCommissionConfigStore } from "@/lib/financial/commissionConfigStore";
import { useInsurersForBranch } from "@/lib/insurers/useInsurersForBranch";
import { BranchSpecificFields, maskPercentInput, parsePercent } from "./BranchSpecificFields";
import { PolicyTaxOverrideFields } from "./PolicyTaxOverrideFields";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { setCommissionPayout } from "@/lib/financial/financeiro.functions";
import { useTeam, isSeller } from "@/lib/team/teamStore";
import { useRole } from "@/lib/auth/roleStore";
import { createPolicyCommission } from "@/lib/financial/financeiro.functions";

type Props = { open: boolean; onOpenChange: (v: boolean) => void; policy: Policy | null };

const BRANCHES: Branch[] = ["Auto", "Vida", "Residencial", "Empresarial", "Saúde", "Consórcio"];
const BASE_STATUSES: { key: PolicyStatus; label: string }[] = [
  { key: "ativa", label: "Ativa" },
  { key: "pendente", label: "Pendente" },
  { key: "vencida", label: "Vencida" },
  { key: "cancelada", label: "Cancelada" },
];

export function EditPolicyDialog({ open, onOpenChange, policy }: Props) {
  const { updatePolicy } = usePolicies();
  const { getConfig } = useCommissionConfigStore();

  const [branch, setBranch] = useState<Branch>("Auto");
  const [insurer, setInsurer] = useState<Insurer>("Porto Seguro");
  const [premium, setPremium] = useState("");
  const [premioLiquido, setPremioLiquido] = useState("");
  const [startDate, setStartDate] = useState<Date | undefined>(undefined);
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [status, setStatus] = useState<PolicyStatus>("ativa");
  const [touched, setTouched] = useState(false);

  const [commissionStr, setCommissionStr] = useState("");
  const [healthScheme, setHealthScheme] = useState<"agenciamento" | "vitalicio">("agenciamento");
  const [healthAnniversary, setHealthAnniversary] = useState("");
  const [anniversaryTouched, setAnniversaryTouched] = useState(false);
  const [healthInitialValue, setHealthInitialValue] = useState("");
  const [healthCategory, setHealthCategory] = useState("");
  const [healthCoparticipation, setHealthCoparticipation] = useState(false);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [consortiumGroup, setConsortiumGroup] = useState("");
  const [consortiumQuota, setConsortiumQuota] = useState("");
  const [consortiumType, setConsortiumType] = useState<"Imóvel" | "Auto" | undefined>(undefined);
  const [comissaoLiquida, setComissaoLiquida] = useState<boolean | undefined>(undefined);
  const [taxaImposto, setTaxaImposto] = useState<number | undefined>(undefined);
  const { members: team } = useTeam();
  const sellers = useMemo(() => team.filter(isSeller), [team]);
  const setPayoutFn = useServerFn(setCommissionPayout);
  const createCommissionFn = useServerFn(createPolicyCommission);
  const { isAdmin } = useRole();
  const qc = useQueryClient();
  const [assigneeId, setAssigneeId] = useState("");
  const [repasseStr, setRepasseStr] = useState("");
  const [commissionIds, setCommissionIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open || !policy) return;
    setAssigneeId(policy.assigneeId ?? "");
    setRepasseStr("");
    setCommissionIds([]);
    (async () => {
      const { data: comms } = await supabase
        .from("commissions")
        .select("id,status")
        .eq("policy_id", policy.id);
      const ids = (comms ?? [])
        .filter((c) => !["cancelada", "estornada", "devolvido"].includes(c.status))
        .map((c) => c.id);
      setCommissionIds(ids);
      if (!ids.length) return;
      const { data: pays } = await supabase
        .from("commission_payouts")
        .select("user_id,percentual_repasse")
        .in("commission_id", ids)
        .limit(1);
      const p0 = pays?.[0];
      if (p0) {
        setAssigneeId(p0.user_id);
        setRepasseStr(String(p0.percentual_repasse).replace(".", ","));
      }
    })();
  }, [open, policy]);

  useEffect(() => {
    if (open && policy) {
      setBranch(policy.branch);
      setInsurer(policy.insurer);
      setPremium(formatBRLDecimal(policy.premium));
      setPremioLiquido(policy.premioLiquido != null ? formatBRLDecimal(policy.premioLiquido) : "");
      setStartDate(policy.startDate ? parseDue(policy.startDate) : undefined);
      setEndDate(policy.endDate ? parseDue(policy.endDate) : undefined);
      setStatus(policy.status);
      setTouched(false);
      setCommissionStr(
        policy.commissionPct != null ? String(policy.commissionPct).replace(".", ",") : "",
      );
      const initialScheme = policy.commissionScheme;
      if (policy.branch === "Saúde") {
        setHealthScheme(initialScheme === "vitalicio" ? "vitalicio" : "agenciamento");
      } else {
        setHealthScheme("agenciamento");
      }
      setHealthAnniversary(isoToDdmm(policy.healthAnniversary));
      setAnniversaryTouched(!!policy.healthAnniversary);
      setHealthInitialValue(
        policy.healthInitialValue ? formatBRLDecimal(policy.healthInitialValue) : "",
      );
      setHealthCategory(policy.healthCategory ?? "");
      setHealthCoparticipation(!!policy.healthCoparticipation);
      setBeneficiaries(policy.beneficiaries ?? []);
      setConsortiumGroup(policy.consortiumGroup ?? "");
      setConsortiumQuota(policy.consortiumQuota ?? "");
      setConsortiumType(policy.consortiumType);
      setComissaoLiquida(policy.comissaoLiquida);
      setTaxaImposto(policy.taxaImposto);
    }
  }, [open, policy]);

  const branchInsurers = useInsurersForBranch(branch, open);
  const availableInsurers = useMemo(
    () => (policy && !branchInsurers.includes(policy.insurer) ? [policy.insurer, ...branchInsurers] : branchInsurers),
    [branchInsurers, policy],
  );

  useEffect(() => {
    if (!availableInsurers.includes(insurer)) {
      setInsurer(availableInsurers[0]);
    }
  }, [availableInsurers, insurer]);


  const premiumNum = useMemo(() => parseMoneyInput(premium), [premium]);
  const liquidoNum = useMemo(() => parseMoneyInput(premioLiquido), [premioLiquido]);
  const commissionPct = useMemo(() => parsePercent(commissionStr), [commissionStr]);
  const commissionValue = useMemo(
    () => policyCommissionPreview(branch, premiumNum, liquidoNum, commissionPct),
    [branch, premiumNum, liquidoNum, commissionPct],
  );

  const endDateRequired = !(branch === "Saúde" && status !== "cancelada");

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (premiumNum <= 0) e.premium = "Prêmio deve ser maior que zero";
    const liquidError = netPremiumError(branch, premiumNum, liquidoNum);
    if (liquidError) e.premioLiquido = liquidError;
    if (!startDate) e.startDate = "Selecione a data de início";
    if (endDateRequired && !endDate) e.endDate = "Selecione a data de fim";
    if (endDateRequired && startDate && endDate && endDate <= startDate)
      e.endDate = "Fim deve ser após início";
    return e;
  }, [branch, premiumNum, liquidoNum, startDate, endDate, endDateRequired]);

  const valid = Object.keys(errors).length === 0;

  if (!policy) return null;

  const canSetRenovada = !!policy.renewedToId;
  const statuses = canSetRenovada
    ? [...BASE_STATUSES, { key: "renovada" as PolicyStatus, label: "Renovada" }]
    : BASE_STATUSES;

  const submit = async () => {
    setTouched(true);
    if (!valid || !startDate) {
      toast.error("Revise os campos obrigatórios");
      return;
    }
    if (branch === "Saúde") {
      const invalid = beneficiaries.find((b) => !b.name.trim() || !b.birthDate);
      if (invalid) {
        toast.error("Informe nome e data de nascimento de todos os beneficiários");
        return;
      }
    }

    const healthInitialNum = parseMoneyInput(healthInitialValue);
    try {
      await updatePolicy(policy.id, {
        clientName: policy.clientName,
        branch,
        insurer,
        premium: premiumNum,
        premioLiquido: liquidoNum,
        startDate: localYmd(startDate),
        endDate: endDate ? localYmd(endDate) : "",
        status,
        assigneeId: assigneeId || policy.assigneeId,
        commissionPct: commissionPct || undefined,
        comissaoLiquida,
        taxaImposto,
        commissionScheme:
          branch === "Saúde" ? healthScheme : branch === "Consórcio" ? "unica" : undefined,
        healthAnniversary:
          branch === "Saúde" ? annivToISO(healthAnniversary, startDate) : undefined,
        healthInitialValue: branch === "Saúde" ? healthInitialNum || undefined : undefined,
        healthCategory: branch === "Saúde" ? healthCategory || undefined : undefined,
        healthCoparticipation: branch === "Saúde" ? healthCoparticipation : undefined,
        beneficiaries: branch === "Saúde" && beneficiaries.length ? beneficiaries : undefined,
        consortiumGroup: branch === "Consórcio" ? consortiumGroup || undefined : undefined,
        consortiumQuota: branch === "Consórcio" ? consortiumQuota || undefined : undefined,
        consortiumType: branch === "Consórcio" ? consortiumType : undefined,
      });
      const repPct = Math.min(100, parsePercent(repasseStr));
      const base = branch === "Saúde" ? liquidoNum || premiumNum : liquidoNum;
      if (isAdmin && !commissionIds.length && commissionPct > 0 && base > 0) {
        await createCommissionFn({
          data: {
            policyId: policy.id,
            baseCalculo: base,
            percentual: commissionPct,
            modelo: "adiantamento",
            parcelas: 1,
            ...(assigneeId && repPct > 0 ? { repasseUserId: assigneeId, repassePct: repPct } : {}),
          },
        });
        qc.invalidateQueries();
      } else if (isAdmin && assigneeId && repasseStr.trim() !== "" && commissionIds.length) {
        for (const cid of commissionIds) {
          await setPayoutFn({ data: { commissionId: cid, userId: assigneeId, pct: repPct } });
        }
        qc.invalidateQueries({ queryKey: ["finance-commissions"] });
        qc.invalidateQueries();
      }
      toast.success(`Apólice ${policy.number} atualizada`);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Não foi possível salvar a apólice: ${msg}`);
    }
  };

  const showErr = (key: string) => touched && errors[key];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar apólice</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-muted-foreground">Número</Label>
              <Input
                value={policy.number}
                disabled
                className="mt-1.5 rounded-xl bg-muted border-0 font-mono"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Cliente</Label>
              <Input
                value={policy.clientName}
                disabled
                className="mt-1.5 rounded-xl bg-muted border-0"
              />
            </div>

            <div>
              <Label className="text-xs text-muted-foreground">Ramo *</Label>
              <Select value={branch} onValueChange={(v) => setBranch(v as Branch)}>
                <SelectTrigger className="mt-1.5 rounded-xl bg-muted border-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BRANCHES.map((b) => (
                    <SelectItem key={b} value={b}>
                      {b}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Seguradora *</Label>
              <Select value={insurer} onValueChange={(v) => setInsurer(v as Insurer)}>
                <SelectTrigger className="mt-1.5 rounded-xl bg-muted border-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableInsurers.map((i) => (
                    <SelectItem key={i} value={i}>
                      {i}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs text-muted-foreground">
                {branch === "Saúde" ? "Prêmio mensal *" : "Prêmio anual *"}
              </Label>
              <Input
                inputMode="decimal"
                value={premium}
                onChange={(e) => setPremium(e.target.value.replace(/[^\d.,]/g, ""))}
                onBlur={() => {
                  if (premiumNum > 0) setPremium(formatBRLDecimal(premiumNum));
                }}
                onFocus={() => setPremium(premiumNum ? String(premiumNum).replace(".", ",") : "")}
                placeholder="R$ 0,00"
                className="mt-1.5 rounded-xl bg-muted border-0"
              />
              {showErr("premium") && (
                <p className="text-xs text-destructive mt-1">{errors.premium}</p>
              )}
            </div>
            <div>
              <Label htmlFor="edit-policy-net-premium" className="text-xs text-muted-foreground">
                {branch === "Saúde" ? "Prêmio Líquido" : "Prêmio Líquido *"}
              </Label>
              <Input
                id="edit-policy-net-premium"
                inputMode="decimal"
                value={premioLiquido}
                onChange={(e) => setPremioLiquido(e.target.value.replace(/[^\d.,]/g, ""))}
                onBlur={() => {
                  if (liquidoNum > 0) setPremioLiquido(formatBRLDecimal(liquidoNum));
                }}
                onFocus={() => setPremioLiquido(liquidoNum ? String(liquidoNum).replace(".", ",") : "")}
                placeholder="R$ 0,00"
                className="mt-1.5 rounded-xl bg-muted border-0"
              />
              {showErr("premioLiquido") && (
                <p className="text-xs text-destructive mt-1">{errors.premioLiquido}</p>
              )}
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Status *</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as PolicyStatus)}>
                <SelectTrigger className="mt-1.5 rounded-xl bg-muted border-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statuses.map((s) => (
                    <SelectItem key={s.key} value={s.key}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs text-muted-foreground">Início vigência *</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "mt-1.5 w-full justify-start rounded-xl bg-muted border-0 font-normal",
                      !startDate && "text-muted-foreground",
                    )}
                  >
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    {startDate ? formatDateShort(localYmd(startDate)) : "Selecionar"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={setStartDate}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              {showErr("startDate") && (
                <p className="text-xs text-destructive mt-1">{errors.startDate}</p>
              )}
            </div>
            {endDateRequired && (
              <div>
                <Label className="text-xs text-muted-foreground">Fim vigência *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "mt-1.5 w-full justify-start rounded-xl bg-muted border-0 font-normal",
                        !endDate && "text-muted-foreground",
                      )}
                    >
                      <CalendarIcon className="h-4 w-4 mr-2" />
                      {endDate ? formatDateShort(localYmd(endDate)) : "Selecionar"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={endDate}
                      onSelect={setEndDate}
                      initialFocus
                      className={cn("p-3 pointer-events-auto")}
                    />
                  </PopoverContent>
                </Popover>
                {showErr("endDate") && (
                  <p className="text-xs text-destructive mt-1">{errors.endDate}</p>
                )}
              </div>
            )}
          </div>

          <BranchSpecificFields
            branch={branch}
            startDate={startDate}
            healthAnniversary={healthAnniversary}
            setHealthAnniversary={setHealthAnniversary}
            anniversaryTouched={anniversaryTouched}
            setAnniversaryTouched={setAnniversaryTouched}
            healthInitialValue={healthInitialValue}
            setHealthInitialValue={setHealthInitialValue}
            healthCategory={healthCategory}
            setHealthCategory={setHealthCategory}
            healthCoparticipation={healthCoparticipation}
            setHealthCoparticipation={setHealthCoparticipation}
            beneficiaries={beneficiaries}
            setBeneficiaries={setBeneficiaries}
            consortiumGroup={consortiumGroup}
            setConsortiumGroup={setConsortiumGroup}
            consortiumQuota={consortiumQuota}
            setConsortiumQuota={setConsortiumQuota}
            consortiumType={consortiumType}
            setConsortiumType={setConsortiumType}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-muted-foreground">Comissão (%)</Label>
              <Input
                inputMode="decimal"
                value={commissionStr}
                onChange={(e) => setCommissionStr(maskPercentInput(e.target.value))}
                placeholder="0"
                className="mt-1.5 rounded-xl bg-muted border-0"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Valor da comissão</Label>
              <Input
                value={formatBRL(commissionValue)}
                disabled
                className="mt-1.5 rounded-xl bg-muted border-0"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-muted-foreground">Vendedor</Label>
              <Select value={assigneeId} onValueChange={setAssigneeId}>
                <SelectTrigger className="mt-1.5 rounded-xl bg-muted border-0">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {(sellers.some((m) => m.id === assigneeId)
                    ? sellers
                    : [...sellers, ...team.filter((m) => m.id === assigneeId)]
                  ).map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Repasse (%)</Label>
              <Input
                inputMode="decimal"
                value={repasseStr}
                onChange={(e) => setRepasseStr(maskPercentInput(e.target.value))}
                placeholder="0"
                disabled={!isAdmin || (!commissionIds.length && commissionPct <= 0)}
                className="mt-1.5 rounded-xl bg-muted border-0"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Valor do repasse</Label>
              <Input
                value={formatBRL((commissionValue * Math.min(100, parsePercent(repasseStr))) / 100)}
                disabled
                className="mt-1.5 rounded-xl bg-muted border-0"
              />
            </div>
          </div>
          {!isAdmin ? (
            <p className="text-xs text-muted-foreground -mt-3">
              Apenas administradores podem definir o repasse do vendedor.
            </p>
          ) : !commissionIds.length && commissionPct <= 0 ? (
            <p className="text-xs text-muted-foreground -mt-3">
              Informe a Comissão (%) da apólice para habilitar o repasse do vendedor.
            </p>
          ) : !commissionIds.length ? (
            <p className="text-xs text-muted-foreground -mt-3">
              Ao salvar, a comissão e o repasse serão lançados no Financeiro.
            </p>
          ) : null}

          {branch === "Saúde" && (
            <div>
              <Label className="text-xs text-muted-foreground">Tipo de comissão</Label>
              <Select
                value={healthScheme}
                onValueChange={(v) => setHealthScheme(v as typeof healthScheme)}
              >
                <SelectTrigger className="mt-1.5 rounded-xl bg-muted border-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="agenciamento">Agenciamento + recorrência</SelectItem>
                  <SelectItem value="vitalicio">Vitalício</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <PolicyTaxOverrideFields
            branch={branch}
            insurer={insurer}
            comissaoLiquida={comissaoLiquida}
            setComissaoLiquida={setComissaoLiquida}
            taxaImposto={taxaImposto}
            setTaxaImposto={setTaxaImposto}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            className="rounded-xl bg-brand text-brand-foreground hover:bg-brand/90"
            onClick={submit}
          >
            Salvar alterações
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
