import { describe, expect, it } from 'vitest';
import {
  parseEagleLbrLibrary,
  parseExternal3dFile,
  parseFusionCpsPostprocessor,
  parseFusionToolsLibrary,
} from './app/externalFileImporters';

describe('External CAD, CAM & Electronics File Importers', () => {
  it('parses ISO-10303 STEP and ASCII STL files cleanly', () => {
    const stepText = [
      'ISO-10303-21;',
      'HEADER;',
      "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
      'ENDSEC;',
      'DATA;',
      "#10 = CARTESIAN_POINT('Origin',(0.,0.,0.));",
      "#11 = DIRECTION('Z',(0.,0.,1.));",
      "#12 = ADVANCED_BREP_SHAPE_REPRESENTATION('Cortizo',(#10),#11);",
      'ENDSEC;',
      'END-ISO-10303-21;',
    ].join('\n');
    const stepBuf = new TextEncoder().encode(stepText).buffer;
    const stepRes = parseExternal3dFile('bracket.step', stepBuf);
    expect(stepRes.format).toBe('STEP');
    expect(stepRes.watertight).toBe(true);
    expect(stepRes.entityOrTriangleCount).toBeGreaterThanOrEqual(3);
    expect(stepRes.schemaOrUnit).toContain('AUTOMOTIVE_DESIGN');

    const stlAscii = `solid cube
      facet normal 0 0 1
        outer loop
          vertex 0 0 0
          vertex 1 0 0
          vertex 0 1 0
        endloop
      endfacet
    endsolid cube`;
    const stlRes = parseExternal3dFile('cap.stl', new TextEncoder().encode(stlAscii).buffer);
    expect(stlRes.format).toBe('STL_ASCII');
    expect(stlRes.entityOrTriangleCount).toBe(1);
    expect(stlRes.watertight).toBe(true);
  });

  it('parses Wavefront OBJ and native F3D/3MF containers', () => {
    const objText = 'v 0 0 0\nv 10 0 0\nv 10 10 0\nf 1 2 3\n';
    const objRes = parseExternal3dFile('profile.obj', new TextEncoder().encode(objText).buffer);
    expect(objRes.format).toBe('OBJ');
    expect(objRes.vertexCount).toBe(3);
    expect(objRes.entityOrTriangleCount).toBe(1);

    const zipBytes = new Uint8Array(256);
    zipBytes[0] = 0x50;
    zipBytes[1] = 0x4b;
    zipBytes[2] = 0x03;
    zipBytes[3] = 0x04;
    const f3dRes = parseExternal3dFile('wintergarden.f3d', zipBytes.buffer);
    expect(f3dRes.format).toBe('FUSION_F3D');
    expect(f3dRes.watertight).toBe(true);
  });

  it('parses Fusion 360 .cps postprocessors and .tools cutter libraries', () => {
    const cpsText = `
      description = "Emmegi 5-Axis Phantomatic";
      vendor = "Emmegi S.p.A.";
      extension = "iso";
      tolerance = spatial(0.002, MM);
      function onOpen() {}
      function onLinear5D() {}
      function onClose() {}
    `;
    const cps = parseFusionCpsPostprocessor('emmegi5x.cps', cpsText);
    expect(cps.description).toBe('Emmegi 5-Axis Phantomatic');
    expect(cps.vendor).toBe('Emmegi S.p.A.');
    expect(cps.extension).toBe('iso');
    expect(cps.supports5Axis).toBe(true);
    expect(cps.hooksDetected).toContain('onOpen');

    const toolsJson = JSON.stringify({
      data: [
        {
          description: 'Single Flute Alu D8',
          type: 'flat end mill',
          geometry: { DC: 8, NOF: 1 },
          'post-process': { number: 12 },
          'start-values': { presets: [{ n: 18000, v_f: 2600 }] },
        },
      ],
    });
    const lib = parseFusionToolsLibrary('cortizo-alu.tools', toolsJson);
    expect(lib.format).toBe('JSON_TOOLS');
    expect(lib.tools).toHaveLength(1);
    expect(lib.tools[0]?.diameterMm).toBe(8);
    expect(lib.tools[0]?.toolNumber).toBe(12);
    expect(lib.tools[0]?.spindleRpm).toBe(18000);
  });

  it('parses EAGLE / Fusion Electronics .lbr XML component libraries', () => {
    const lbrXml = `<?xml version="1.0" encoding="utf-8"?>
      <eagle>
        <drawing>
          <library>
            <description>Somfy &amp; LED Driver Library</description>
            <packages>
              <package name="SOIC8"><smd name="1"/><smd name="2"/><smd name="3"/><smd name="4"/></package>
              <package name="TERMINAL-2P"><pad name="1"/><pad name="2"/></package>
            </packages>
            <symbols>
              <symbol name="RS485_TRX"/>
            </symbols>
            <devicesets>
              <deviceset name="MAX485CSA"/>
              <deviceset name="WAGO-24V-IN"/>
            </devicesets>
          </library>
        </drawing>
      </eagle>`;
    const res = parseEagleLbrLibrary('cortizo_ctrl.lbr', lbrXml);
    expect(res.packages).toEqual(['SOIC8', 'TERMINAL-2P']);
    expect(res.symbols).toEqual(['RS485_TRX']);
    expect(res.devices.map((d) => d.name)).toEqual(['MAX485CSA', 'WAGO-24V-IN']);
    expect(res.totalPadsAndSmds).toBe(6);
  });
});
