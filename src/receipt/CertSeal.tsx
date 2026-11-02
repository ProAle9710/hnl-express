import { Circle, Path, Svg, Text as SvgText } from "react-native-svg";

import { hig } from "@/theme";

type Props = {
  size?: number;
};

export function CertSeal({ size = 104 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" overflow="visible" accessibilityLabel="Sello HN Xpress">
      <Circle cx="60" cy="60" r="44" fill="#FFFFFF" stroke={hig.navy} strokeWidth="2" />
      <Circle cx="60" cy="60" r="36" fill="none" stroke={hig.yellow} strokeWidth="2.5" />
      <Path
        d="M44 61 L54 71 L78 47"
        fill="none"
        stroke={hig.navy}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <SvgText x="60" y="32" fill={hig.navy} fontSize="7.5" fontWeight="700" textAnchor="middle">
        HNL XPRESS
      </SvgText>
      <SvgText x="60" y="92" fill={hig.navy} fontSize="7" fontWeight="700" textAnchor="middle">
        CERTIFICA
      </SvgText>
    </Svg>
  );
}
