import React, { useState, useEffect, useRef } from 'react'
import { 
  Mic, 
  MicOff, 
  Sparkles, 
  CheckCircle2, 
  Languages, 
  AlertCircle, 
  ArrowRight, 
  RefreshCw,
  Volume2,
  FileText,
  SlidersHorizontal,
  Flame,
  HeartPulse,
  Activity
} from 'lucide-react'
import api from '../../services/api'

const REGIONAL_LANGUAGES = [
  { code: 'ta-IN', short: 'ta', name: 'Tamil', native: 'தமிழ்', placeholder: 'உதாரணம்: எனக்கு மூச்சு விட முடியல, கோச் B4 ல இருக்கேன்...' },
  { code: 'hi-IN', short: 'hi', name: 'Hindi', native: 'हिन्दी', placeholder: 'उदा: सीने में बहुत तेज दर्द हो रहा है, ट्रेन 12637 कोच B4...' },
  { code: 'te-IN', short: 'te', name: 'Telugu', native: 'తెలుగు', placeholder: 'ఉదా: నాకు గుండెల్లో తీవ్రమైన నొప్పి వస్తోంది, ఊపిరి ఆడటం లేదు...' },
  { code: 'kn-IN', short: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', placeholder: 'ಉದಾ: ಪ್ರಯಾಣಿಕರಿಗೆ ಎದೆ ನೋವು ಬರುತ್ತಿದೆ, ಕೋಚ್ B4...' },
  { code: 'ml-IN', short: 'ml', name: 'Malayalam', native: 'മലയാളം', placeholder: 'ഉദാ: ശ്വാസതടസ്സം അനുഭവപ്പെടുന്നു, ട്രെയിൻ 12637 കോച്ച് B4...' },
  { code: 'en-IN', short: 'en', name: 'English', native: 'English', placeholder: 'e.g. Passenger experiencing severe breathing difficulty in coach B4 seat 42...' }
]

// Quick test samples matching user's canonical multi-lingual reporting requirements
const QUICK_SAMPLES = [
  {
    lang: 'ta',
    langName: 'Tamil',
    badge: 'Medical (Breathing)',
    icon: HeartPulse,
    color: 'text-rose-400 border-rose-800 bg-rose-950/60',
    text: 'எனக்கு மூச்சு விட முடியல.'
  },
  {
    lang: 'hi',
    langName: 'Hindi',
    badge: 'Cardiac Alert',
    icon: Activity,
    color: 'text-amber-400 border-amber-800 bg-amber-950/60',
    text: 'सीने में बहुत तेज दर्द हो रहा है और चक्कर आ रहे हैं'
  },
  {
    lang: 'te',
    langName: 'Telugu',
    badge: 'Chest Pain',
    icon: Activity,
    color: 'text-cyan-400 border-cyan-800 bg-cyan-950/60',
    text: 'నాకు గుండెల్లో తీవ్రమైన నొప్పి వస్తోంది, ఊపిరి ఆడటం లేదు'
  },
  {
    lang: 'ta',
    langName: 'Tamil',
    badge: 'Fire / Smoke',
    icon: Flame,
    color: 'text-orange-400 border-orange-800 bg-orange-950/60',
    text: 'கோச் எஸ்-4 ல இருந்து கரும் புகை வருது, தீப்பிடிச்சிருக்கு'
  }
]

export default function MultilingualVoiceAssistant({ onApplyDraft }) {
  const [selectedLang, setSelectedLang] = useState(REGIONAL_LANGUAGES[0]) // Default Tamil
  const [isRecording, setIsRecording] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [aiResult, setAiResult] = useState(null)
  const [errorMsg, setErrorMsg] = useState(null)
  const [speechSupported, setSpeechSupported] = useState(true)

  const recognitionRef = useRef(null)

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setSpeechSupported(false)
      return
    }

    try {
      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = selectedLang.code

      recognition.onresult = (event) => {
        let currentText = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentText += event.results[i][0].transcript
        }
        if (currentText.trim()) {
          setTranscript(currentText)
        }
      }

      recognition.onerror = (event) => {
        console.warn('Speech recognition event:', event.error)
        setIsRecording(false)
      }

      recognition.onend = () => {
        setIsRecording(false)
      }

      recognitionRef.current = recognition
    } catch (e) {
      setSpeechSupported(false)
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort()
        } catch (e) {}
      }
    }
  }, [selectedLang])

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      setErrorMsg('Speech recognition not supported in this browser. You can type or paste in your regional language below.')
      return
    }

    if (isRecording) {
      try {
        recognitionRef.current.stop()
      } catch (e) {}
      setIsRecording(false)
    } else {
      setErrorMsg(null)
      setTranscript('')
      setAiResult(null)
      try {
        recognitionRef.current.lang = selectedLang.code
        recognitionRef.current.start()
        setIsRecording(true)
      } catch (e) {
        console.error('Failed to start recognition:', e)
        setIsRecording(false)
      }
    }
  }

  const handleSelectSample = (sample) => {
    const found = REGIONAL_LANGUAGES.find(l => l.short === sample.lang)
    if (found) setSelectedLang(found)
    setTranscript(sample.text)
    setAiResult(null)
    setErrorMsg(null)
  }

  const handleAnalyzeVoice = async (textToAnalyze = null) => {
    const targetText = (textToAnalyze || transcript).trim()
    if (!targetText) {
      setErrorMsg('Please record, select a quick sample, or type your complaint text first.')
      return
    }

    setAnalyzing(true)
    setErrorMsg(null)

    try {
      const res = await api.post('/incidents/voice-assist', {
        audio_transcript: targetText,
        selected_language: selectedLang.short
      })

      if (res.data.success) {
        setAiResult(res.data)
      } else {
        setErrorMsg(res.data.error || 'Failed to analyze speech.')
      }
    } catch (err) {
      console.error('Voice AI analysis error:', err)
      setErrorMsg('Error processing speech. Please verify connection.')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleApplyToForm = () => {
    if (!aiResult || !onApplyDraft) return

    onApplyDraft({
      title: aiResult.english_title,
      description: `${aiResult.english_description}\n\n[Passenger Spoken in ${aiResult.detected_language_name}]: "${transcript}"`,
      category: aiResult.suggested_category || 'Medical emergency',
      priority: aiResult.suggested_priority || 'CRITICAL',
      coach_number: aiResult.extracted_coach_number || 'B4',
      seat_number: aiResult.extracted_seat_number || '42',
      train_number: aiResult.extracted_train_number || '12637'
    })
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
      {/* Header Deck */}
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30">
            <Languages className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center space-x-2">
              <span>Multilingual Voice & Audio Assistant</span>
              <span className="text-[10px] bg-blue-900/60 text-blue-300 border border-blue-700/60 px-2 py-0.2 rounded-full font-mono">
                Tamil • Hindi • Telugu • English
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Speak or type in your native tongue — AI converts it into an official railway emergency dispatch.
            </p>
          </div>
        </div>

        {/* Language Selector Dropdown */}
        <div className="flex items-center space-x-2">
          <label className="text-xs text-slate-400 font-semibold">Language:</label>
          <select
            value={selectedLang.code}
            onChange={(e) => {
              const found = REGIONAL_LANGUAGES.find((l) => l.code === e.target.value)
              if (found) setSelectedLang(found)
            }}
            className="bg-slate-950 border border-slate-700 text-slate-200 text-xs rounded-xl px-3 py-2 font-semibold focus:border-blue-500 focus:outline-none"
          >
            {REGIONAL_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.native} ({lang.name})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick Regional Sample Prompts */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
          Feature 6: Quick Regional Demo Prompts (One-Click Test):
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
          {QUICK_SAMPLES.map((s, idx) => {
            const Icon = s.icon
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  handleSelectSample(s)
                  handleAnalyzeVoice(s.text)
                }}
                className={`p-2.5 rounded-xl border text-left transition hover:scale-[1.02] shadow-sm flex flex-col justify-between ${s.color}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase">{s.langName} &bull; {s.badge}</span>
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <p className="text-xs font-semibold text-white line-clamp-1 italic">
                  "{s.text}"
                </p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Recording Interface Deck */}
      <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center space-x-2 text-xs text-slate-300">
            <span className="font-semibold">Selected Language:</span>
            <span className="bg-blue-900/60 text-blue-300 px-2.5 py-0.5 rounded font-bold border border-blue-700/60">
              {selectedLang.native} ({selectedLang.name})
            </span>
          </div>

          {/* Microphone Record Button */}
          <button
            type="button"
            onClick={toggleRecording}
            className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition shadow-lg ${
              isRecording
                ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse shadow-rose-900/50'
                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/40'
            }`}
          >
            {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{isRecording ? 'Stop Recording' : `Speak in ${selectedLang.name}`}</span>
          </button>
        </div>

        {/* Live Audio Visualizer Wave */}
        {isRecording && (
          <div className="bg-slate-900/90 border border-rose-800/60 rounded-xl p-3 flex items-center justify-center space-x-1.5">
            <span className="w-1.5 h-6 bg-rose-500 rounded-full animate-bounce"></span>
            <span className="w-1.5 h-10 bg-rose-400 rounded-full animate-bounce [animation-delay:0.1s]"></span>
            <span className="w-1.5 h-8 bg-rose-500 rounded-full animate-bounce [animation-delay:0.2s]"></span>
            <span className="w-1.5 h-12 bg-rose-400 rounded-full animate-bounce [animation-delay:0.3s]"></span>
            <span className="w-1.5 h-7 bg-rose-500 rounded-full animate-bounce [animation-delay:0.15s]"></span>
            <span className="text-xs font-bold text-rose-300 ml-3">Listening to your voice... Speak clearly.</span>
          </div>
        )}

        {/* Transcript Area */}
        <div>
          <label className="text-xs font-semibold text-slate-400 block mb-1.5 flex justify-between">
            <span>Spoken Speech Transcript ({selectedLang.native}):</span>
            {transcript && (
              <button
                type="button"
                onClick={() => setTranscript('')}
                className="text-[11px] text-slate-500 hover:text-slate-300"
              >
                Clear
              </button>
            )}
          </label>
          <textarea
            rows={2}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={selectedLang.placeholder}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Action Button: Analyze Voice with AI */}
        <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
          <div className="text-[11px] text-slate-400">
            {!speechSupported && (
              <span className="text-amber-400">Browser speech API not supported. You can type directly in the box.</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleAnalyzeVoice()}
            disabled={analyzing || !transcript.trim()}
            className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-blue-900/40 flex items-center space-x-2 disabled:opacity-50"
          >
            {analyzing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Translating & Extracting...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-cyan-300" />
                <span>Extract Official Emergency Report</span>
              </>
            )}
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-950/60 border border-rose-800 text-rose-300 text-xs rounded-xl flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* AI Bilingual Analysis & Review Deck */}
      {aiResult && (
        <div className="bg-slate-950 border border-blue-900/70 rounded-xl p-4 space-y-4 shadow-xl animate-fade-in">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span className="font-bold text-xs text-white">
                Speech Standardized ({aiResult.detected_language_name})
              </span>
              <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-800 px-2 py-0.2 rounded font-bold font-mono">
                {aiResult.suggested_priority}
              </span>
            </div>
            <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono">
              Source: {aiResult.source}
            </span>
          </div>

          {/* Bilingual Draft Display */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Passenger's Regional Language Confirmation Card */}
            <div className="bg-blue-950/30 border border-blue-800/60 rounded-xl p-3.5 space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400 block">
                  {aiResult.detected_language_name} (Passenger Verification)
                </span>
                <span className="text-[10px] text-amber-300 font-semibold font-mono">
                  {aiResult.condition_identified}
                </span>
              </div>
              <h4 className="font-bold text-xs text-white">
                {aiResult.regional_title}
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                {aiResult.regional_description}
              </p>
            </div>

            {/* Official English Railway Operation Draft Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                  Official English Standardized Dispatch (Control Room)
                </span>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-1.5 py-0.2 rounded font-bold">
                  {aiResult.suggested_category}
                </span>
              </div>
              <h4 className="font-bold text-xs text-white">
                {aiResult.english_title}
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                {aiResult.english_description}
              </p>
            </div>
          </div>

          {/* Extracted Structured Details */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Category:</span>
              <span className="font-bold text-emerald-400">{aiResult.suggested_category}</span>
            </div>

            <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Condition:</span>
              <span className="font-bold text-amber-400">{aiResult.condition_identified || 'Breathing Difficulty'}</span>
            </div>

            <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Coach Number:</span>
              <span className="font-bold text-cyan-400 font-mono">
                {aiResult.extracted_coach_number || 'B4'}
              </span>
            </div>

            <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Computed Priority:</span>
              <span className="font-black text-rose-400 font-mono">
                {aiResult.suggested_priority || 'P1 - CRITICAL'}
              </span>
            </div>
          </div>

          {/* Apply Draft Button */}
          <div className="pt-2 border-t border-slate-800 flex justify-end">
            <button
              type="button"
              onClick={handleApplyToForm}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-950 flex items-center space-x-1.5"
            >
              <span>Apply Structured Complaint to Form</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
