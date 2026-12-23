"use client";
import { PHONE_PATTERN, type Company } from "@/lib/domain";
import { formatCnpj, validCnpj } from "@/lib/document";
import { joinCity, splitCity, STATES } from "@/lib/company";
import { formatPhone } from "@/lib/whatsapp";
import { Field, type FieldErrors } from "./form-field";

// Ao sair do campo, um CNPJ ou telefone completo ganha a pontuação.
export const punctuate = (input: HTMLInputElement) => {
  if (validCnpj(input.value)) input.value = formatCnpj(input.value);
};
export const phoneProps = {
  type: "tel",
  inputMode: "tel",
  maxLength: 30,
  autoComplete: "tel",
  placeholder: "(11) 99999-9999",
  pattern: PHONE_PATTERN,
  title: "Use números, espaços, parênteses, ponto, + e -",
  onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.value = formatPhone(e.currentTarget.value);
  },
} as const;

// Dados completos da empresa, em Configurações. No cadastro do site basta o que
// identifica a loja (signup-form).
export default function CompanyFields({ company, errors }: { company: Company; errors: FieldErrors }) {
  const place = splitCity(company.city);
  return (
    <div className="form-grid stack">
      <Field label="Nome da empresa" name="name" defaultValue={company.name} error={errors.name} required maxLength={120} autoComplete="organization" />
      <Field label="Final da razão social" optional name="suffix" defaultValue={company.suffix} error={errors.suffix} maxLength={40} placeholder="Ex.: Ltda ou ME" />
      <Field label="CNPJ" name="cnpj" defaultValue={company.cnpj} error={errors.cnpj} maxLength={30} placeholder="00.000.000/0000-00" autoComplete="off" onBlur={(e) => punctuate(e.currentTarget)} />
      <Field label="Telefone ou WhatsApp" name="phone" defaultValue={company.phone} error={errors.phone} {...phoneProps} />
      <Field label="Nome do responsável" name="contact" defaultValue={company.contact} error={errors.contact} maxLength={120} autoComplete="name" />
      <Field label="E-mail da empresa" optional name="companyEmail" type="email" defaultValue={company.email} error={errors.email} maxLength={254} autoComplete="off" placeholder="contato@empresa.com.br" />
      <div className="wide">
        <Field label="Endereço" name="address" defaultValue={company.address} error={errors.address} maxLength={240} autoComplete="street-address" placeholder="Rua, número e bairro" />
      </div>
      <div className="wide city-line">
        <Field label="Cidade" name="cityName" defaultValue={place.city} error={errors.city} maxLength={90} autoComplete="address-level2" />
        <label>
          Estado
          <select name="cityState" defaultValue={place.state} autoComplete="address-level1">
            <option value="">—</option>
            {STATES.map((uf) => (
              <option key={uf}>{uf}</option>
            ))}
          </select>
        </label>
        <Field label="CEP" name="cityZip" defaultValue={place.zip} inputMode="numeric" maxLength={9} placeholder="00000-000" autoComplete="postal-code" />
      </div>
    </div>
  );
}
// `companyEmail` no formulário para não disputar o preenchimento automático com
// o e-mail de acesso. No cadastro do site, os campos que faltam vão em branco.
export function readCompany(data: FormData) {
  const text = (name: string) => String(data.get(name) ?? "");
  return {
    name: text("name"),
    suffix: text("suffix"),
    cnpj: text("cnpj"),
    address: text("address"),
    city: joinCity(text("cityName"), text("cityState"), text("cityZip")),
    email: text("companyEmail"),
    contact: text("contact"),
    phone: text("phone"),
  };
}
