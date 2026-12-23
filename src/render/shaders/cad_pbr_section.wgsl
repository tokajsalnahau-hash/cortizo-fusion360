// ============================================================================
// WebGPU CAD Fragment Shader: Triplanar PBR + ISO 128 Real-Time Section Capping
// ============================================================================

struct SceneUniforms {
    cameraPos: vec3<f32>,
    time: f32,
    lightDir: vec3<f32>,
    lightIntensity: f32,
    lightColor: vec3<f32>,
    ambientIntensity: f32,
    skyColor: vec3<f32>,
    groundColor: vec3<f32>,
    sectionPlane: vec4<f32>,      // xyz = plane normal, w = offset d
    sectionEnabled: u32,
    _pad0: vec3<u32>,
};

struct MaterialUniforms {
    baseColor: vec4<f32>,
    metallic: f32,
    roughness: f32,
    textureScale: f32,
    useTextures: u32,             // 1 = Albedo, 2 = Normal, 4 = Roughness
    sectionCapColor: vec4<f32>,
    hatchAngle: f32,
    hatchSpacing: f32,
    hatchThickness: f32,
    selectionState: u32,          // 0 = normal, 1 = hover, 2 = selected
};

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(1) @binding(0) var<uniform> mat: MaterialUniforms;

@group(1) @binding(1) var texSampler: sampler;
@group(1) @binding(2) var albedoMap: texture_2d<f32>;
@group(1) @binding(3) var normalMap: texture_2d<f32>;
@group(1) @binding(4) var roughnessMap: texture_2d<f32>;

struct FragmentInput {
    @builtin(position) clipPos: vec4<f32>,
    @builtin(front_facing) isFrontFace: bool,
    @location(0) worldPos: vec3<f32>,
    @location(1) worldNormal: vec3<f32>,
};

const PI: f32 = 3.14159265359;

fn getTriplanarWeights(n: vec3<f32>) -> vec3<f32> {
    var weights = abs(n);
    weights = pow(weights, vec3<f32>(4.0));
    return weights / (weights.x + weights.y + weights.z + 0.0001);
}

fn sampleTriplanarColor(tex: texture_2d<f32>, p: vec3<f32>, w: vec3<f32>, scale: f32) -> vec3<f32> {
    let uvX = p.zy * scale;
    let uvY = p.xz * scale;
    let uvZ = p.xy * scale;
    let colX = textureSample(tex, texSampler, uvX).rgb;
    let colY = textureSample(tex, texSampler, uvY).rgb;
    let colZ = textureSample(tex, texSampler, uvZ).rgb;
    return colX * w.x + colY * w.y + colZ * w.z;
}

fn sampleTriplanarNormal(tex: texture_2d<f32>, p: vec3<f32>, n: vec3<f32>, w: vec3<f32>, scale: f32) -> vec3<f32> {
    let uvX = p.zy * scale;
    let uvY = p.xz * scale;
    let uvZ = p.xy * scale;
    let tnormalX = textureSample(tex, texSampler, uvX).xyz * 2.0 - 1.0;
    let tnormalY = textureSample(tex, texSampler, uvY).xyz * 2.0 - 1.0;
    let tnormalZ = textureSample(tex, texSampler, uvZ).xyz * 2.0 - 1.0;
    let worldNormalX = vec3<f32>(0.0, tnormalX.y, tnormalX.x) + n;
    let worldNormalY = vec3<f32>(tnormalY.x, 0.0, tnormalY.y) + n;
    let worldNormalZ = vec3<f32>(tnormalZ.x, tnormalZ.y, 0.0) + n;
    return normalize(worldNormalX * w.x + worldNormalY * w.y + worldNormalZ * w.z);
}

fn computeCrossHatch(worldPos: vec3<f32>, planeNormal: vec3<f32>, angle: f32, spacing: f32, thickness: f32) -> f32 {
    let up = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(1.0, 0.0, 0.0), abs(planeNormal.y) > 0.99);
    let tangent = normalize(cross(up, planeNormal));
    let bitangent = cross(planeNormal, tangent);
    let u = dot(worldPos, tangent);
    let v = dot(worldPos, bitangent);
    let s = sin(angle);
    let c = cos(angle);
    let rotatedCoord = (u * c - v * s) / max(spacing, 0.1);
    let dist = abs(fract(rotatedCoord) - 0.5);
    let aa = fwidth(rotatedCoord);
    return 1.0 - smoothstep(thickness - aa, thickness + aa, dist);
}

fn distributionGGX(N: vec3<f32>, H: vec3<f32>, roughness: f32) -> f32 {
    let a = roughness * roughness;
    let a2 = a * a;
    let NdotH = max(dot(N, H), 0.0);
    let NdotH2 = NdotH * NdotH;
    let denom = (NdotH2 * (a2 - 1.0) + 1.0);
    return a2 / (PI * denom * denom + 0.00001);
}

fn geometrySchlickGGX(NdotV: f32, roughness: f32) -> f32 {
    let r = (roughness + 1.0);
    let k = (r * r) / 8.0;
    return NdotV / (NdotV * (1.0 - k) + k + 0.00001);
}

fn geometrySmith(N: vec3<f32>, V: vec3<f32>, L: vec3<f32>, roughness: f32) -> f32 {
    let NdotV = max(dot(N, V), 0.0);
    let NdotL = max(dot(N, L), 0.0);
    return geometrySchlickGGX(NdotV, roughness) * geometrySchlickGGX(NdotL, roughness);
}

fn fresnelSchlick(cosTheta: f32, F0: vec3<f32>) -> vec3<f32> {
    return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

fn acesToneMapping(x: vec3<f32>) -> vec3<f32> {
    let a = 2.51;
    let b = 0.03;
    let c = 2.43;
    let d = 0.59;
    let e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3<f32>(0.0), vec3<f32>(1.0));
}

@fragment
fn fs_main(in: FragmentInput) -> @location(0) vec4<f32> {
    if (scene.sectionEnabled == 1u) {
        let distToPlane = dot(in.worldPos, scene.sectionPlane.xyz) + scene.sectionPlane.w;
        if (distToPlane > 0.0) {
            discard;
        }
    }

    if (scene.sectionEnabled == 1u && !in.isFrontFace) {
        let hatchFactor = computeCrossHatch(
            in.worldPos,
            scene.sectionPlane.xyz,
            mat.hatchAngle,
            mat.hatchSpacing,
            mat.hatchThickness
        );
        let capBase = mat.sectionCapColor.rgb;
        let hatchLineColor = capBase * 0.35;
        let finalCapColor = mix(capBase, hatchLineColor, hatchFactor);
        let gammaCap = pow(finalCapColor, vec3<f32>(1.0 / 2.2));
        return vec4<f32>(gammaCap, 1.0);
    }

    var N = normalize(in.worldNormal);
    let weights = getTriplanarWeights(N);

    var albedo = mat.baseColor.rgb;
    var roughness = clamp(mat.roughness, 0.04, 1.0);
    let metallic = clamp(mat.metallic, 0.0, 1.0);

    if ((mat.useTextures & 1u) != 0u) {
        albedo *= sampleTriplanarColor(albedoMap, in.worldPos, weights, mat.textureScale);
    }
    if ((mat.useTextures & 2u) != 0u) {
        N = sampleTriplanarNormal(normalMap, in.worldPos, N, weights, mat.textureScale);
    }
    if ((mat.useTextures & 4u) != 0u) {
        let roughSample = sampleTriplanarColor(roughnessMap, in.worldPos, weights, mat.textureScale).r;
        roughness = clamp(roughness * roughSample, 0.04, 1.0);
    }

    let V = normalize(scene.cameraPos - in.worldPos);
    let L = normalize(scene.lightDir);
    let H = normalize(V + L);

    let F0 = mix(vec3<f32>(0.04), albedo, metallic);
    let NDF = distributionGGX(N, H, roughness);
    let G = geometrySmith(N, V, L, roughness);
    let F = fresnelSchlick(max(dot(H, V), 0.0), F0);

    let numerator = NDF * G * F;
    let denominator = 4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0) + 0.0001;
    let specular = numerator / denominator;

    let kS = F;
    var kD = vec3<f32>(1.0) - kS;
    kD *= (1.0 - metallic);

    let NdotL = max(dot(N, L), 0.0);
    let directLight = (kD * albedo / PI + specular) * scene.lightColor * scene.lightIntensity * NdotL;

    let hemiFactor = N.y * 0.5 + 0.5;
    let envAmbient = mix(scene.groundColor, scene.skyColor, hemiFactor);
    let fresnelRim = fresnelSchlick(max(dot(N, V), 0.0), F0);
    let ambient = (kD * albedo * envAmbient + fresnelRim * envAmbient * (1.0 - roughness)) * scene.ambientIntensity;

    var color = directLight + ambient;

    if (mat.selectionState == 1u) {
        let rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);
        color = mix(color, vec3<f32>(0.1, 0.7, 1.0), 0.25 + rim * 0.45);
    } else if (mat.selectionState == 2u) {
        color = mix(color, vec3<f32>(0.05, 0.45, 0.95), 0.45);
    }

    color = acesToneMapping(color);
    color = pow(color, vec3<f32>(1.0 / 2.2));
    return vec4<f32>(color, mat.baseColor.a);
}
