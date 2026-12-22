/**
 * Network's wired and private links, as the Network frames draw them (desktop-settings-network-*): one card of the
 * things with colours of their own (SE-18), each VPN on mauve under a shield and each Ethernet port on blue under its
 * plug, white glyphs on the colour's tile in both modes (CO-14); a link that is up says so in success's green with a
 * tick. An Ethernet port's facts (address, router, DNS, MAC) follow in a card of plain facts, with no knobs (SE-6):
 * each name quiet at the left and its value in ink beside it, left-aligned (`Fact`, D1106).
 */

import { CHECK, Knob, type RistrettoName, SPACE, TYPE, WEIGHT } from "@dashios/ui";
import { Svg, Text, View } from "@mirinjs/metal";
import type { EthernetInfo, VpnConnection } from "../../../network/index.ts";
import { Caption, Group } from "../../../shared/cards/index.ts";
import { ETHERNET, SHIELD } from "../../../shared/settings/index.ts";
import { useColors } from "../../colors.ts";
import { Spot } from "../../spot.tsx";
import { Switch } from "../../ui.tsx";
import { PAGE } from "../row.tsx";
import { Fact, Failure, ListRow, Value } from "./parts.tsx";

/** A thing with a colour of its own: its glyph white on that colour's tile (SE-18, CO-14). */
const Thing = ({ glyph, colour }: { glyph: string; colour: RistrettoName }) => <Knob glyph={glyph} size={PAGE.knob} colour={colour} />;

/** A link that is up, as the frames say it: a tick and the words in success's green. */
function Up({ children, testID }: { children: string; testID?: string }) {
  const colors = useColors();
  return (
    <View testID={testID} style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: SPACE.xs }}>
      <Svg markup={CHECK} size={TYPE.panel.detail.size} color={colors.success} />
      <Text numberOfLines={1} style={{ fontSize: TYPE.panel.body.size, fontWeight: WEIGHT.semibold, color: colors.success }}>
        {children}
      </Text>
    </View>
  );
}

/** What a VPN's row says under its name while it changes, while it is up, and otherwise. */
function vpnDetail(vpn: VpnConnection, working: string | undefined): string {
  if (working === "connecting") return "Connecting…";
  if (working === "disconnecting") return "Disconnecting…";
  if (vpn.active) return "Connected";
  return vpn.kind === "wireguard" ? "WireGuard" : "Not connected";
}

function VpnRow({ vpn, working, onSet }: { vpn: VpnConnection; working: string | undefined; onSet: (vpn: VpnConnection, up: boolean) => void }) {
  return (
    <ListRow testID={`net-vpn:${vpn.name}`} name={vpn.name} detail={vpnDetail(vpn, working)} leading={<Thing glyph={SHIELD} colour="mauve" />}>
      <Switch testID={`net-vpn-switch:${vpn.name}`} on={vpn.active || working === "connecting"} onChange={(up) => working === undefined && onSet(vpn, up)} />
    </ListRow>
  );
}

/** A port's row: where a link or the search for Ethernet's status lands (network/status). */
function EthernetRow({ device, named }: { device: EthernetInfo; named: boolean }) {
  return (
    <Spot id="network/status">
      <ListRow
        testID={`net-ethernet-row:${device.name}`}
        name={named ? `Ethernet · ${device.name}` : "Ethernet"}
        detail={device.connected ? (device.connection ?? device.name) : "Not connected"}
        leading={<Thing glyph={ETHERNET} colour="blue" />}
      >
        {device.connected ? <Up testID="net-ethernet-status">Connected</Up> : <Value testID="net-ethernet-status">Not connected</Value>}
      </ListRow>
    </Spot>
  );
}

/**
 * A port's facts, once it has any: a card of plain facts under "Details" (say it once, D1101: the card above already
 * says "Ethernet"), or under the port's own name where there are two.
 */
function EthernetFacts({ device, named }: { device: EthernetInfo; named: boolean }) {
  if (!device.connected && device.mac === null) return null;
  return (
    <>
      <Caption above>{named ? `Ethernet · ${device.name}` : "Details"}</Caption>
      <Group testID={`net-ethernet:${device.name}`}>
        {device.connected && (
          <>
            <Fact id="network/ip-address" testID="net-ethernet-ip">
              {device.address ?? "Unknown"}
            </Fact>
            {device.mask !== null && <Fact id="network/subnet-mask">{device.mask}</Fact>}
            {device.router !== null && <Fact id="network/router">{device.router}</Fact>}
            {device.dns.length > 0 && (
              <Fact id="network/dns-servers" testID="net-ethernet-dns">
                {device.dns}
              </Fact>
            )}
          </>
        )}
        {device.mac !== null && (
          <Fact id="network/mac-address" testID="net-ethernet-mac">
            {device.mac}
          </Fact>
        )}
      </Group>
    </>
  );
}

export interface LinksProps {
  ethernet: readonly EthernetInfo[];
  vpns: readonly VpnConnection[];
  /** Whether NetworkManager answered: without it there are no VPNs to list or to miss. */
  vpnsKnown: boolean;
  busy: Readonly<Record<string, string>>;
  failed: string | null;
  onSet: (vpn: VpnConnection, up: boolean) => void;
}

/** The VPNs and the Ethernet ports in one card of things, then each port's facts. */
export function Links({ ethernet, vpns, vpnsKnown, busy, failed, onSet }: LinksProps) {
  const shown = vpnsKnown ? vpns : [];
  const named = ethernet.length > 1;
  return (
    <>
      {shown.length + ethernet.length > 0 && (
        <Group testID="net-links">
          {shown.map((vpn) => (
            <VpnRow key={vpn.uuid} vpn={vpn} working={busy[vpn.uuid]} onSet={onSet} />
          ))}
          {ethernet.map((device) => (
            <EthernetRow key={device.name} device={device} named={named} />
          ))}
        </Group>
      )}
      {failed !== null && (
        <Failure testID="net-vpn-failure">{`“${failed}” could not be changed. A VPN that needs a password or a code is connected from NetworkManager's own tools.`}</Failure>
      )}
      {ethernet.map((device) => (
        <EthernetFacts key={device.name} device={device} named={named} />
      ))}
      {/* No VPN yet: said under its own heading, after the ports' facts, not hung under the Ethernet card (D1101). */}
      {vpnsKnown && vpns.length === 0 && (
        <>
          <Caption above>VPN</Caption>
          <Caption>No VPNs yet. One you set up with your VPN provider’s app appears here.</Caption>
        </>
      )}
    </>
  );
}
