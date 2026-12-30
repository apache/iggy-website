/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import {
  Activity,
  Binary,
  Bot,
  Boxes,
  ChartNoAxesCombined,
  Cpu,
  Globe,
  HardDrive,
  Layers,
  MemoryStick,
  Monitor,
  Network,
  Radio,
  RadioTower,
  RefreshCw,
  Server,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { architecture, platform, useCases } from "@/lib/docs-overview.mjs";

type Topic = {
  title: string;
  description: string;
  url: string;
  upcoming?: boolean;
  architecture?: boolean;
  links?: { label: string; url: string }[];
};

function withIcons(topics: Topic[], icons: LucideIcon[]) {
  return topics.map((topic, index) => ({ ...topic, Icon: icons[index] }));
}

export const architectureTopics = withIcons(architecture, [Cpu, RefreshCw, Layers, Boxes]);
export const featureTopics = withIcons(platform, [
  Binary, HardDrive, MemoryStick, SlidersHorizontal, Network, RadioTower,
  Server, Globe, RefreshCw, Settings2, ShieldCheck, Monitor,
]);
export const useCaseTopics = withIcons(useCases, [
  Bot, Workflow, Network, ChartNoAxesCombined, Radio, Activity,
]);
