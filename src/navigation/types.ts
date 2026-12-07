import type { NavigatorScreenParams } from "@react-navigation/native";

export type ReceiptStackParamList = {
  Captura: undefined;
  Revision: {
    imageBase64: string;
    mimeType: string;
  };
};

export type ClientsStackParamList = {
  Lista: undefined;
  Detalle: { clientId: string };
};

export type AdminStackParamList = {
  Menu: undefined;
  Usuarios: undefined;
  Roles: undefined;
  Monedas: undefined;
  Pagos: undefined;
};

export type TabParamList = {
  Panel: undefined;
  Clientes: NavigatorScreenParams<ClientsStackParamList> | undefined;
  Comprobante: undefined;
  Admin: NavigatorScreenParams<AdminStackParamList> | undefined;
  Ganancias: {
    receiptId?: string;
    clientId?: string;
    charged?: string;
    currency?: string;
    transactionId?: string;
  } | undefined;
};
