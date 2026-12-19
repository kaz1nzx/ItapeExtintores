import { PHONE_PATTERN, type Company } from "@/lib/domain";
import { formatCnpj, validCnpj } from "@/lib/document";

// Ao sair do campo, um CNPJ completo ganha a pontuação.
const punctuate = (input: HTMLInputElement) => {
  if (validCnpj(input.value)) input.value = formatCnpj(input.value);
};
// Campos da empresa, os mesmos no cadastro do site e em Configurações. No
// cadastro (`required`), tudo o que identifica a empresa é obrigatório.
export default function CompanyFields({
  company,
  required = false,
}: {
  company: Company;
  required?: boolean;
}) {
  return (
    <div className="form-grid">
      <label>Nome da empresa<input name="name" defaultValue={company.name} required maxLength={120} autoComplete="organization" /></label>
      <label>Complemento da razão social {required && <span className="optional">(opcional)</span>}<input name="suffix" defaultValue={company.suffix} maxLength={40} placeholder="Ex.: Ltda" /></label>
      <label>CNPJ<input name="cnpj" defaultValue={company.cnpj} required={required} maxLength={30} placeholder="00.000.000/0000-00" autoComplete="off" onBlur={(e) => punctuate(e.currentTarget)} /></label>
      <label>Responsável / contato<input name="contact" defaultValue={company.contact} required={required} maxLength={120} autoComplete="name" /></label>
      <label>Endereço<input name="address" defaultValue={company.address} required={required} maxLength={240} autoComplete="street-address" placeholder="Rua, número e bairro" /></label>
      <label>Cidade / UF / CEP<input name="city" defaultValue={company.city} required={required} maxLength={120} placeholder="São Paulo / SP / 01000-000" /></label>
      <label>E-mail da empresa {required && <span className="optional">(opcional)</span>}<input name="companyEmail" type="email" defaultValue={company.email} maxLength={254} autoComplete="off" placeholder="contato@empresa.com.br" /></label>
      <label>Telefone<input name="phone" type="tel" inputMode="tel" defaultValue={company.phone} required={required} maxLength={30} autoComplete="tel" placeholder="(11) 99999-9999" pattern={PHONE_PATTERN} title="Use números, espaços, parênteses, ponto, + e -" /></label>
    </div>
  );
}
// `companyEmail` no formulário para não disputar o preenchimento automático com
// o e-mail de acesso, na mesma tela de cadastro.
export function readCompany(data: FormData) {
  const text = (name: string) => String(data.get(name) ?? "");
  return {
    name: text("name"),
    suffix: text("suffix"),
    cnpj: text("cnpj"),
    address: text("address"),
    city: text("city"),
    email: text("companyEmail"),
    contact: text("contact"),
    phone: text("phone"),
  };
}
