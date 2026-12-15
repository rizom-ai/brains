/** @jsxImportSource react */
import { OperatorMasthead } from "@brains/operator-view-react";
import type { JSX } from "react";
import type { DashboardArtwork } from "./types";

export function Masthead(props: {
  title: string;
  tagline: string | undefined;
  artwork: DashboardArtwork | undefined;
}): JSX.Element {
  const { logo, cover, introduction = "" } = props.artwork ?? {};
  return (
    <OperatorMasthead
      className="masthead"
      title={props.title}
      description={introduction || props.tagline}
      avatar={
        logo
          ? (className): JSX.Element => (
              <img className={className} src={logo} alt="" />
            )
          : undefined
      }
      cover={
        cover
          ? (className): JSX.Element => (
              <img className={className} src={cover} alt="" />
            )
          : undefined
      }
    />
  );
}
