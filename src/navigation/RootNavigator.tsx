import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { useSession } from "@/auth/session";
import type {
  AdminStackParamList,
  ClientsStackParamList,
  ReceiptStackParamList,
  TabParamList,
} from "@/navigation/types";
import { CaptureScreen } from "@/screens/CaptureScreen";
import { ClientDetailScreen } from "@/screens/ClientDetailScreen";
import { ClientsScreen } from "@/screens/ClientsScreen";
import { AdminCurrenciesScreen } from "@/screens/AdminCurrenciesScreen";
import { AdminPayMethodsScreen } from "@/screens/AdminPayMethodsScreen";
import { AdminRolesScreen } from "@/screens/AdminRolesScreen";
import { AdminScreen } from "@/screens/AdminScreen";
import { AdminUsersScreen } from "@/screens/AdminUsersScreen";
import { DashboardScreen } from "@/screens/DashboardScreen";
import { LoginScreen } from "@/screens/LoginScreen";
import { ProfitScreen } from "@/screens/ProfitScreen";
import { ReviewScreen } from "@/screens/ReviewScreen";
import { SharedReceiptScreen } from "@/screens/SharedReceiptScreen";
import { readShareKey } from "@/receipt/exportReceipt";
import { hig } from "@/theme";
import { Text, View } from "react-native";
import { AppLayout } from "@/components/AppLayout";
import { Loader } from "@/components/Loader";
import { signOut } from "firebase/auth";
import { auth } from "@/firebase/client";
import { Button } from "@/components/Button";

const Stack = createNativeStackNavigator<ReceiptStackParamList>();
const ClientsNav = createNativeStackNavigator<ClientsStackParamList>();
const AdminNav = createNativeStackNavigator<AdminStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: "transparent",
    primary: hig.blue,
    card: "transparent",
    text: hig.label,
    border: hig.separator,
  },
};

function ClientsStack() {
  return (
    <ClientsNav.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }}>
      <ClientsNav.Screen name="Lista" component={ClientsScreen} />
      <ClientsNav.Screen name="Detalle" component={ClientDetailScreen} />
    </ClientsNav.Navigator>
  );
}

function AdminStack() {
  const { staff } = useSession();
  return (
    <AdminNav.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }}>
      <AdminNav.Screen name="Menu" component={AdminScreen} />
      {staff?.perms.staff !== "off" ? <AdminNav.Screen name="Usuarios" component={AdminUsersScreen} /> : null}
      {staff?.perms.roles !== "off" ? <AdminNav.Screen name="Roles" component={AdminRolesScreen} /> : null}
      {staff?.perms.roles !== "off" || staff?.perms.staff !== "off" ? (
        <AdminNav.Screen name="Monedas" component={AdminCurrenciesScreen} />
      ) : null}
      {staff?.perms.roles !== "off" || staff?.perms.staff !== "off" ? (
        <AdminNav.Screen name="Pagos" component={AdminPayMethodsScreen} />
      ) : null}
    </AdminNav.Navigator>
  );
}

function ReceiptStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerTintColor: hig.blue,
        headerTitleStyle: { fontFamily: hig.font, fontSize: 17, fontWeight: "600" },
        headerStyle: { backgroundColor: "#FFFFFF" },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: "transparent" },
      }}
    >
      <Stack.Screen name="Captura" component={CaptureScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Revision" component={ReviewScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}

export function RootNavigator() {
  const shareKey = readShareKey();
  const { ready, user, staff, error } = useSession();
  if (shareKey) return <SharedReceiptScreen shareKey={shareKey} />;
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
        <Loader />
      </View>
    );
  }
  if (!user) return <LoginScreen />;
  if (!staff) {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: hig.grouped }}>
        <Text style={{ color: hig.label, fontSize: 17, marginBottom: 12 }}>
          {error || "Este usuario no está habilitado."}
        </Text>
        <Button
          label="Cerrar sesión"
          tone="danger"
          icon={<Ionicons name="log-out-outline" size={20} color={hig.red} />}
          onPress={() => void signOut(auth)}
        />
      </View>
    );
  }
  const perms = staff.perms;
  const start =
    perms.panel !== "off"
      ? "Panel"
      : perms.clients !== "off"
        ? "Clientes"
        : perms.receipts !== "off"
          ? "Comprobante"
          : perms.profit !== "off"
            ? "Ganancias"
            : perms.staff !== "off" || perms.roles !== "off"
              ? "Admin"
              : "Panel";
  if (
    perms.panel === "off" &&
    perms.clients === "off" &&
    perms.receipts === "off" &&
    perms.profit === "off" &&
    perms.staff === "off" &&
    perms.roles === "off"
  ) {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: hig.grouped }}>
        <Text style={{ color: hig.label, fontSize: 17, marginBottom: 12 }}>Este rol no tiene módulos.</Text>
        <Button
          label="Cerrar sesión"
          tone="danger"
          icon={<Ionicons name="log-out-outline" size={20} color={hig.red} />}
          onPress={() => void signOut(auth)}
        />
      </View>
    );
  }
  return (
    <NavigationContainer theme={navTheme}>
      <AppLayout>
      <Tab.Navigator
        initialRouteName={start}
        screenOptions={{
          headerShown: false,
          freezeOnBlur: true,
          lazy: true,
          sceneStyle: { backgroundColor: "transparent" },
          tabBarActiveTintColor: hig.navy,
          tabBarInactiveTintColor: hig.secondary,
          tabBarStyle: {
            backgroundColor: "#FFFFFF",
            borderTopColor: hig.separator,
            minHeight: 49,
          },
          tabBarLabelStyle: { fontFamily: hig.font, fontSize: 10 },
        }}
      >
        {perms.panel !== "off" ? (
        <Tab.Screen
          name="Panel"
          component={DashboardScreen}
          options={{
            tabBarIcon: ({ color, size }) => <Ionicons name="stats-chart-outline" color={color} size={size} />,
          }}
        />
        ) : null}
        {perms.clients !== "off" ? (
        <Tab.Screen
          name="Clientes"
          component={ClientsStack}
          options={{
            tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" color={color} size={size} />,
          }}
        />
        ) : null}
        {perms.receipts !== "off" ? (
        <Tab.Screen
          name="Comprobante"
          component={ReceiptStack}
          options={{
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="document-text-outline" color={color} size={size} />
            ),
          }}
        />
        ) : null}
        {perms.profit !== "off" ? (
        <Tab.Screen
          name="Ganancias"
          component={ProfitScreen}
          options={{
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="calculator-outline" color={color} size={size} />
            ),
          }}
        />
        ) : null}
        {perms.staff !== "off" || perms.roles !== "off" ? (
          <Tab.Screen
            name="Admin"
            component={AdminStack}
            options={{
              title: "Admin",
              tabBarLabel: "Admin",
              tabBarIcon: ({ color, size }) => <Ionicons name="shield-outline" color={color} size={size} />,
            }}
          />
        ) : null}
      </Tab.Navigator>
      </AppLayout>
    </NavigationContainer>
  );
}
