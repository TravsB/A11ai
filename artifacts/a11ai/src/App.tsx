import { Switch, Route } from "wouter";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import Landing from "@/pages/Landing";
import SignIn from "@/pages/SignIn";
import SignUp from "@/pages/SignUp";
import Studio from "@/pages/Studio";
import Docs from "@/pages/Docs";
import Palette from "@/pages/Palette";
import Guide from "@/pages/Guide";
import Preferences from "@/pages/Preferences";
import NotFound from "@/pages/not-found";

export default function App() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Switch>
          <Route path="/" component={Landing} />
          <Route path="/sign-in" component={SignIn} />
          <Route path="/sign-up" component={SignUp} />
          <Route path="/studio" component={Studio} />
          <Route path="/docs" component={Docs} />
          <Route path="/palette" component={Palette} />
          <Route path="/guide" component={Guide} />
          <Route path="/preferences" component={Preferences} />
          <Route component={NotFound} />
        </Switch>
      </main>
      <SiteFooter />
    </div>
  );
}
