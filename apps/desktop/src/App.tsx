import { useEffect, useState } from "react";
import { ChildSession } from "./components/ChildSession";
import { Connectivity } from "./components/Connectivity";
import { SignOut } from "./components/SignOut";
import { Alert, Card } from "./components/ui";
import { api, errorMessage } from "./lib/api";
import { useApp } from "./lib/store";
import { Achievements } from "./screens/Achievements";
import { GameScreen } from "./screens/GameScreen";
import { Hub } from "./screens/Hub";
import { Parent } from "./screens/Parent";
import { PinEntry, PinSetup } from "./screens/Pin";
import { Profiles } from "./screens/Profiles";
import { Login } from "./screens/Login";
import { Register } from "./screens/Register";
import { ResetPassword } from "./screens/ResetPassword";
import { Welcome } from "./screens/Welcome";

const screens = {
  welcome: Welcome,
  register: Register,
  login: Login,
  reset: ResetPassword,
  pinSetup: PinSetup,
  profiles: Profiles,
  pinEntry: PinEntry,
  parent: Parent,
  hub: Hub,
  achievements: Achievements,
  game: GameScreen,
};

const signedOutScreens = ["welcome", "register", "login", "reset"];

export function App() {
  const { screen, start } = useApp();
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    api.bootstrap().then(start, (error) => setFailure(errorMessage(error)));
  }, [start]);

  if (failure) {
    return (
      <Card title="We couldn't start" mascot="🛠️">
        <Alert>{failure}</Alert>
      </Card>
    );
  }
  if (screen === "loading") return <p className="p-6 text-center">Loading…</p>;
  const Current = screens[screen];
  return (
    <>
      <Current />
      {!signedOutScreens.includes(screen) && <SignOut key={screen} />}
      <ChildSession />
      <Connectivity />
    </>
  );
}
