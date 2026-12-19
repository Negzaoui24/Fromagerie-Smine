import React from "react";

export default function WholesaleOrderForm({
  customer,
  onCustomerChange,
  commercialOptions,
  selectedCommercialId,
  onCommercialChange
}) {
  const keepFocusedFieldVisible = (event) => {
    event.target.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <div className="commercial-wholesale-form" onFocus={keepFocusedFieldVisible}>
      <label className="commercial-client-field">
        <span>Nom / raison sociale</span>
        <input
          type="text"
          value={customer.nom}
          onChange={(event) => onCustomerChange("nom", event.target.value)}
          placeholder="Nom du client en gros"
          autoComplete="organization"
        />
      </label>
      <label className="commercial-client-field">
        <span>Téléphone</span>
        <input
          type="tel"
          value={customer.phone}
          onChange={(event) => onCustomerChange("phone", event.target.value)}
          placeholder="+216 ..."
          autoComplete="tel"
        />
      </label>
      <label className="commercial-client-field">
        <span>Email</span>
        <input
          type="email"
          value={customer.email}
          onChange={(event) => onCustomerChange("email", event.target.value)}
          placeholder="client@exemple.com"
          autoComplete="email"
        />
      </label>
      <label className="commercial-client-field">
        <span>Localisation</span>
        <input
          type="text"
          value={customer.localisation}
          onChange={(event) => onCustomerChange("localisation", event.target.value)}
          placeholder="Ville, quartier..."
          autoComplete="address-level2"
        />
      </label>
      <label className="commercial-client-field">
        <span>Commercial référent</span>
        <select value={selectedCommercialId} onChange={(event) => onCommercialChange(event.target.value)}>
          <option value="">Choisissez un commercial</option>
          {commercialOptions.map((commercial) => (
            <option key={commercial._id} value={commercial._id}>
              {commercial.username}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
