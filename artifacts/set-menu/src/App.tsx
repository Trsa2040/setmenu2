import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Layout } from "@/components/layout";
import { AuthProvider, useAuth } from "@/lib/auth";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Cafes from "@/pages/cafes";
import RestaurantDetail from "@/pages/restaurant-detail";
import Favorites from "@/pages/favorites";
import OwnerDashboard from "@/pages/owner";
import AdminDashboard from "@/pages/admin";
import ManagementHome from "@/pages/management";
import RegisterPage from "@/pages/register";
import LoginPage from "@/pages/login";

const queryClient = new QueryClient();

function ProtectedOwnerRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Redirect to="/management/login" />;
  return <OwnerDashboard />;
}

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/cafes" component={Cafes} />
        <Route path="/restaurant/:id" component={RestaurantDetail} />
        <Route path="/favorites" component={Favorites} />
        <Route path="/management" component={ManagementHome} />
        <Route path="/management/login" component={LoginPage} />
        <Route path="/management/owner" component={ProtectedOwnerRoute} />
        <Route path="/management/admin" component={AdminDashboard} />
        <Route path="/management/register" component={RegisterPage} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <Router />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
