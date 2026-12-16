import { useState, useEffect } from 'react'
import useSpeechRecognition from '../../hooks/useSpeechRecognition'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import styles from './AIAssistant.module.css'
import { supabase } from '../../SupabaseCli'
import { userAuth } from '../../context/AuthContext'
import { loadMessages, saveMessages } from '../../services/chatServices'
import { requestAi } from '../../services/aiRequests'
import sidebar from '../../assets/sidebar.svg'

export default function ChatUI(props) {
    const [messageHistory, setMessage] = useState([])
    const [inputText, setInputText] = useState('')
    const { transcript, isListening, startListening, stopListening, setIsListening } = useSpeechRecognition()
    const [AIResponse, setAIResponse] = useState("")
    const [usedVoice, setUsedVoice] = useState(false)
    const [loadingMessages, setLoadingMessages] = useState(false)
    const [requestError, setRequestError] = useState('')
    const { session, isGuest } = userAuth()
    const user = session?.user

    // sync transcript into input when voice is used
    const displayText = isListening ? transcript : inputText
    useEffect(() => {
        async function fetchMessages() {
            if (!props.conversationId) {
                setMessage([]);
                // return;
            }
            if(props.conversationId && user?.id && !isGuest) {
                setLoadingMessages(true)
                const data = await loadMessages(props.conversationId);
                console.log("Loaded messages:", data);
                setMessage(data);

                setLoadingMessages(false);
            } else {
                setLoadingMessages(false)
            }
        }

        fetchMessages();
    }, [user, props.conversationId, isGuest]);

    // Functions for main Chat UI
    async function handleSend() {
        
        if (isListening) {
            stopListening()
            setInputText(transcript)  // copy transcript into input when stopped
            setUsedVoice(true)
        }

        const textToSend = inputText.trim() || transcript.trim()
        if (!textToSend) return;
        setRequestError('')

        let convID = props.conversationId;
        let convoData = null;

        if(!convID && user?.id && !isGuest) {
            const { data, error } = await supabase
                .from('conversation')
                .insert({user_id: user.id, title: textToSend, created_at: new Date().toISOString()})
                .select()
                .single()
            
            convoData = data;
            convID = convoData.id
        }
        
        // Add user's message to the chat
        setInputText('')  // clear input after sending
        const user_msg = {
            ...(convID && { conversation_id: convID }),
            ...(user?.id && !isGuest && { user_id: user.id }),
            role: "user",
            content: textToSend,
            created_at: new Date().toISOString()
        }
        setMessage(prev => [...prev, user_msg])
        if (user?.id && !isGuest) await saveMessages(user_msg)

        // Loading for AI
        const AI_think = {
            ...(convID && { conversation_id: convID }),
            ...(user?.id && !isGuest && { user_id: user.id }),
            role: "assistant",
            content: "Thinking...",
            created_at: new Date().toISOString()
        }
        setMessage(prev => [...prev, AI_think])

        // Send the message to API
        let data
        try {
            data = await requestAi('/api/chat', {
                message: textToSend,
                history: messageHistory,
            }, {
                isGuest,
                accessToken: isGuest ? undefined : session?.access_token,
            })
        } catch (error) {
            setMessage(prev => prev.filter(msg => msg !== AI_think))
            setRequestError(error instanceof Error ? error.message : 'Chat request failed.')
            setUsedVoice(false)
            return
        }
        
        const AI_msg = {
            ...(convID && { conversation_id: convID }),
            ...(user?.id && !isGuest && { user_id: user.id }),
            role: "assistant",
            content: data.response,
            created_at: new Date().toISOString()
        }
        setMessage(prev =>
            prev.map(msg =>
                msg.content === "Thinking..."
                    ? AI_msg
                    : msg
            )
        )
        
        if (user?.id && !isGuest) await saveMessages(AI_msg)
        setLoadingMessages(false)

        if (convoData) {
            props.onConversationCreated(convoData);
        }
        // optional: speak the response back
        if (usedVoice) {
            const utterance = new SpeechSynthesisUtterance(data.response)
            utterance.lang = 'en-US'
            window.speechSynthesis.speak(utterance)
        }
        setUsedVoice(false)
        
    }

    function handleMicButton() {
        if (isListening) {
            stopListening()
            setInputText(transcript.trim())  // copy transcript into input when stopped
            setUsedVoice(true)
        } else {
            setInputText('')
            startListening()
            setUsedVoice(false)
        }
    }

    // reset usedVoice when user starts typing manually
    function handleInputChange(e) {
        setInputText(e.target.value)
        setUsedVoice(false)  // typing overrides voice mode
    }

    // send on Enter key
    function handleKeyDown(e) {
        if (e.key === 'Enter') handleSend()
    }

    return (
        <div className={styles["chat-UI"]}>
            <div className={styles["sous-header"]}>
                <h1>SOUS</h1>
                <p>Your AI Culinary Assistant</p>
            </div>
            <div className={styles["chat-history"]}>
                {loadingMessages && <p>Loading chat...</p>}
                {requestError && <p role="alert">{requestError}</p>}
                {messageHistory.length === 0 && (
                    <p className={styles["sous-msg"]}>
                        Good day. I'm SOUS, your culinary assistant. Ask me anything — 
                        from how long to rest a steak to what to make with leftover rice.
                    </p>
                )}
                {messageHistory.map((msg, i) => (
                    <div key={i} className={styles[msg.role === 'user' ? 'user-msg' : 'sous-msg']}>
                        {msg.role === 'assistant' && <span className={styles["sous-tag"]}>SOUS</span>}
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.content}
                        </ReactMarkdown>
                    </div>
                ))}
            </div>

            <div className={styles["controls"]}>
                <input className={styles['input_query']} 
                                    type="text" 
                                    placeholder={isListening ? '🎙 Listening...' : 'Ask SOUS anything...'}
                                    aria-label='Add query'
                                    name="Query"
                                    value={inputText}
                                    onChange={handleInputChange}
                                    onKeyDown={handleKeyDown}
                />
                <button onClick={handleMicButton} className={styles['mic-button']} aria-label={isListening ? 'Stop recording' : 'Start recording'}>
                    {isListening ? '⏹' : '🎙'}
                </button>

                <button className={styles['send-button']} onClick={handleSend}>
                    Send to SOUS
                </button>
            </div>
        </div>
    )
}
// 
