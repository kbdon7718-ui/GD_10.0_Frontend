import { createContext, useContext, useMemo, useState } from "react";

const TemporaryLocalPartnershipContext = createContext(null);

const createLocalId = () =>
  `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

/**
 * Temporary in-memory partnership state.
 *
 * There is no partnership backend endpoint yet. This provider deliberately does
 * not read or write localStorage: changes last only for the current mounted app
 * session and are lost on reload. Replace it with a domain API wrapper when the
 * backend contract exists.
 */
export function TemporaryLocalPartnershipProvider({ children }) {
  const [partners, setPartners] = useState([]);
  const [partnerWithdrawals, setPartnerWithdrawals] = useState([]);

  const value = useMemo(() => ({
    partners,
    partnerWithdrawals,
    addPartner: (partner) =>
      setPartners((current) => [...current, { ...partner, id: createLocalId() }]),
    updatePartner: (id, updates) =>
      setPartners((current) =>
        current.map((partner) => partner.id === id ? { ...partner, ...updates } : partner)
      ),
    deletePartner: (id) => {
      setPartners((current) => current.filter((partner) => partner.id !== id));
      setPartnerWithdrawals((current) =>
        current.filter((withdrawal) => withdrawal.partnerId !== id)
      );
    },
    addPartnerWithdrawal: (withdrawal) =>
      setPartnerWithdrawals((current) => [
        ...current,
        { ...withdrawal, id: createLocalId() },
      ]),
    updatePartnerWithdrawal: (id, updates) =>
      setPartnerWithdrawals((current) =>
        current.map((withdrawal) =>
          withdrawal.id === id ? { ...withdrawal, ...updates } : withdrawal
        )
      ),
    deletePartnerWithdrawal: (id) =>
      setPartnerWithdrawals((current) =>
        current.filter((withdrawal) => withdrawal.id !== id)
      ),
  }), [partners, partnerWithdrawals]);

  return (
    <TemporaryLocalPartnershipContext.Provider value={value}>
      {children}
    </TemporaryLocalPartnershipContext.Provider>
  );
}

export function useTemporaryLocalPartnership() {
  const context = useContext(TemporaryLocalPartnershipContext);
  if (!context) {
    throw new Error(
      "useTemporaryLocalPartnership must be used within TemporaryLocalPartnershipProvider"
    );
  }
  return context;
}