/**
 * Network: Wi-Fi (the radio on sapphire, the network you are on, the others
 * in range, and the networks you know, each with Forget), then the VPNs
 * NetworkManager already has (connect or disconnect; adding one is
 * NetworkManager's own) and Ethernet, each on its colour's tile, and each
 * Ethernet port's address, router, DNS and MAC (network-links.tsx). Wi-Fi
 * is the Control Center's store, so a join here is a join there; a machine
 * without Wi-Fi hardware shows no Wi-Fi. An agent's Wi-Fi rules stay (no
 * passwords): the password is asked on its own sheet.
 */

import { Loading, TYPE } from "@dashios/ui";
import { Svg, Text } from "@mirinjs/metal";
import { useEffect, useState } from "react";
import { LOCK } from "../../../control-center/glyphs.ts";
import { useDevices } from "../../../control-center/index.ts";
import { wifiGlyph } from "../../../glyphs.ts";
import { useNetInfo } from "../../../network/index.ts";
import { Caption, Group, Note } from "../../../shared/cards/index.ts";
import { paneTitle } from "../../../shared/settings/index.ts";
import { chooseNetwork } from "../../../wifi/flow.ts";
import { joinMessage } from "../../../wifi/networks.ts";
import { useWifi, type WifiState } from "../../../wifi/store.ts";
import type { SavedNetwork, WifiNetwork } from "../../../wifi/types.ts";
import { useColors } from "../../colors.ts";
import type { PaneServices } from "../../services.ts";
import { Page, Switch } from "../../ui.tsx";
import { Setting } from "../setting.tsx";
import { Links } from "./network-links.tsx";
import { ConfirmDelete, Failure, KindMark, ListRow, MiniButton } from "./parts.tsx";

function NetworkRow({ network, current, state, onJoin }: { network: WifiNetwork; current: boolean; state: WifiState; onJoin: (network: WifiNetwork) => void }) {
  const colors = useColors();
  const joining = state.join.phase === "joining";
  const thisOne = state.join.phase === "joining" && state.join.key === network.key;
  const detail = current ? "Connected" : network.known ? "Known network" : network.secured ? "Password required" : "Open";
  return (
    <ListRow testID={`net-wifi:${network.ssid}`} name={network.ssid} detail={detail}>
      <KindMark glyph={wifiGlyph(network.bars)} />
      {network.secured && <Svg markup={LOCK} size={11} color={colors.textMuted} />}
      {!current &&
        (thisOne ? (
          <Text style={{ fontSize: TYPE.panel.detail.size, color: colors.textMuted }}>Joining…</Text>
        ) : (
          <MiniButton testID={`net-join:${network.ssid}`} label="Join" disabled={joining} onPress={() => onJoin(network)} />
        ))}
    </ListRow>
  );
}

/** The networks joined before; forgetting one asks first, in its row. */
function KnownNetworks({ state, onForget }: { state: ReturnType<typeof useWifi>; onForget: (saved: SavedNetwork) => void }) {
  return (
    <>
      <Caption above>Known networks</Caption>
      <Group testID="net-known">
        {state.saved.map((saved) => (
          <ListRow
            key={saved.key}
            testID={`net-known:${saved.ssid}`}
            name={saved.ssid}
            detail={state.current?.key === saved.key ? "Connected" : "Joins automatically when in range"}
          >
            <ConfirmDelete testID={`net-forget:${saved.ssid}`} verb="Forget" onDelete={() => onForget(saved)} />
          </ListRow>
        ))}
      </Group>
      <Caption>Forgetting a network deletes its saved password; you enter it again to rejoin.</Caption>
    </>
  );
}

function WifiSection({ services, on, onRadio }: { services: PaneServices; on: boolean; onRadio: (on: boolean) => void }) {
  const { wifi } = services;
  const state = useWifi(wifi);
  useEffect(() => {
    wifi.open();
    return () => wifi.close();
  }, [wifi]);
  // Switching the radio on is the moment to look again.
  useEffect(() => {
    if (on) {
      void wifi.refresh();
      void wifi.rescan();
    }
  }, [on, wifi]);

  const join = (network: WifiNetwork) => void chooseNetwork(wifi, network, (secured) => services.askWifiPassword(secured));
  const failure = state.join.phase === "failed" ? `“${state.join.ssid}”: ${joinMessage(state.join.reason)}` : null;
  const known = state.networks.filter((network) => network.known);
  const others = state.networks.filter((network) => !network.known);
  return (
    <>
      <Group testID="net-wifi-switch">
        <Setting
          id="network/wi-fi"
          colour="sapphire"
          detail={!on ? "Off" : state.current ? `Connected to ${state.current.ssid}` : state.scanning ? "Looking for networks…" : "Not connected"}
        >
          <Switch testID="net-wifi-radio" on={on} onChange={onRadio} />
        </Setting>
      </Group>
      {on && state.available === false && (
        <Group>
          <Note testID="net-wifi-unavailable">Wi-Fi isn't available on this computer.</Note>
        </Group>
      )}
      {on && state.available !== false && (
        <>
          <Group testID="net-wifi-list">
            {state.current && <NetworkRow network={state.current} current state={state} onJoin={join} />}
            {known.map((network) => (
              <NetworkRow key={network.key} network={network} current={false} state={state} onJoin={join} />
            ))}
            {others.map((network) => (
              <NetworkRow key={network.key} network={network} current={false} state={state} onJoin={join} />
            ))}
            {state.current === null &&
              state.networks.length === 0 &&
              (state.scanning || state.available === null ? (
                <Loading testID="net-wifi-none" label="Looking for networks…" />
              ) : (
                <Note testID="net-wifi-none">No networks found. Move closer to one, or check that its router is on.</Note>
              ))}
          </Group>
          {failure && <Failure testID="net-wifi-failure">{failure}</Failure>}
          {state.saved.length > 0 && <KnownNetworks state={state} onForget={(saved) => void wifi.forget(saved)} />}
        </>
      )}
    </>
  );
}

export function NetworkPane({ services }: { services: PaneServices }) {
  const { devices, netinfo } = services;
  const radios = useDevices(devices);
  const info = useNetInfo(netinfo);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void devices.refresh().then(() => setLoaded(true));
    netinfo.open();
    return () => netinfo.close();
  }, [devices, netinfo]);

  // No Wi-Fi hardware reads as a radio that cannot be asked (control-center/radios.ts).
  const hasWifi = radios.wifi !== null;
  if (loaded && !hasWifi && info.available === false) {
    return (
      <Page title={paneTitle("network")}>
        <Group>
          <Note testID="net-unavailable">Network settings aren't available on this computer.</Note>
        </Group>
      </Page>
    );
  }
  return (
    <Page title={paneTitle("network")}>
      {hasWifi && <WifiSection services={services} on={radios.wifi === true} onRadio={(on) => void devices.setWifi(on)} />}
      <Links
        ethernet={info.ethernet}
        vpns={info.vpns}
        vpnsKnown={info.available !== false}
        busy={info.busy}
        failed={info.failed}
        onSet={(vpn, up) => void netinfo.setVpn(vpn.uuid, up)}
      />
      {loaded && !hasWifi && info.ethernet.length === 0 && info.available === true && (
        <Group>
          <Note testID="net-nothing">This computer has no Wi-Fi or Ethernet connection to show.</Note>
        </Group>
      )}
    </Page>
  );
}
